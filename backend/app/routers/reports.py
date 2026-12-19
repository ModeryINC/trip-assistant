"""Section 13: the AI report of a trip (one per trip), its draft and the per-person quota."""

import json
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import utcnow
from app.deps import CurrentUser, DbSession
from app.models import Entry, GpxTrack, Report, ReportStatus, Trip
from app.schemas.reports import GeneratedOut, GenerateIn, QuotaOut, ReportIn, ReportOut, Story
from app.services import ai
from app.services.trips import as_utc, not_found, owned_trip

router = APIRouter(tags=["reports"])


def _writer(request: Request) -> ai.StoryWriter | None:
    writer: ai.StoryWriter | None = request.app.state.writer
    return writer


Writer = Annotated[ai.StoryWriter | None, Depends(_writer)]


def report_of(db: Session, trip: Trip) -> Report | None:
    return db.scalar(
        select(Report).where(Report.trip_id == trip.id).order_by(Report.updated_at.desc())
    )


def story_of(report: Report) -> Story:
    return Story.model_validate(json.loads(report.content))


def _out(report: Report) -> ReportOut:
    return ReportOut(
        **story_of(report).model_dump(),
        status=report.status,
        model=report.model,
        updated_at=as_utc(report.updated_at),
    )


@router.get("/ai/quota")
def get_quota(user: CurrentUser) -> QuotaOut:
    return ai.quota(user, utcnow())


@router.get("/trips/{trip_id}/report", responses={404: {"description": "No report yet"}})
def get_report(trip_id: uuid.UUID, user: CurrentUser, db: DbSession) -> ReportOut:
    report = report_of(db, owned_trip(db, user, trip_id))
    if report is None:
        raise not_found()
    return _out(report)


@router.put("/trips/{trip_id}/report")
def save_report(trip_id: uuid.UUID, body: ReportIn, user: CurrentUser, db: DbSession) -> ReportOut:
    trip = owned_trip(db, user, trip_id)
    report = report_of(db, trip) or Report(trip_id=trip.id)
    report.content = Story(title=body.title, sections=body.sections).model_dump_json()
    report.status = body.status
    db.add(report)
    db.commit()
    return _out(report)


@router.post(
    "/trips/{trip_id}/report",
    responses={
        409: {"description": "A section to rewrite, but no report or no such section"},
        429: {"description": "No reports left for now; Retry-After says when"},
        502: {"description": "The AI provider failed; the report is not used up"},
        503: {"description": "AI is not configured on this server"},
    },
)
def generate_report(
    trip_id: uuid.UUID,
    body: GenerateIn,
    user: CurrentUser,
    db: DbSession,
    writer: Writer,
) -> GeneratedOut:
    trip = owned_trip(db, user, trip_id)
    if writer is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "ai_unavailable")
    report = report_of(db, trip)
    if body.section is not None and (
        report is None or body.section >= len(story_of(report).sections)
    ):
        raise HTTPException(status.HTTP_409_CONFLICT, "no_section")
    wait = ai.take_token(db, user, utcnow())
    if wait:
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS, "ai_quota", headers={"Retry-After": str(wait)}
        )
    db.commit()  # spent before the slow call; take_token settles two tabs racing for the last

    entries = db.scalars(select(Entry).where(Entry.trip_id == trip.id).order_by(Entry.taken_at))
    tracks = db.scalars(select(GpxTrack).where(GpxTrack.trip_id == trip.id))
    facts = ai.facts(trip, list(entries), list(tracks))
    if body.section is None or report is None:
        instructions = ai.instructions(body.language)
    else:
        instructions = ai.section_instructions(body.language, body.section)
        facts += f"\n<report>\n{report.content}\n</report>"
    try:
        story = writer.write(instructions, facts)
    except ai.AiFailed as error:
        ai.give_back(db, user, utcnow())
        db.commit()
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "ai_failed") from error

    if report is not None and body.section is not None:
        # only the asked section changes, whatever else the model rewrote
        old = story_of(report)
        if body.section < len(story.sections):
            old.sections[body.section] = story.sections[body.section]
        story = old
    report = report or Report(trip_id=trip.id)
    report.content = story.model_dump_json()
    report.status = ReportStatus.DRAFT  # new text is read before it goes public again
    report.model = writer.model
    db.add(report)
    db.commit()
    return GeneratedOut(report=_out(report), quota=ai.quota(user, utcnow()))
