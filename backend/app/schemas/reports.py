from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

from app.models import ReportStatus

Heading = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
Body = Annotated[str, StringConstraints(strip_whitespace=True, max_length=8000)]


class Section(BaseModel):
    heading: Heading
    body: Body


class Story(BaseModel):
    """A trip report: a title and a few sections, each a heading over plain paragraphs."""

    title: Heading
    sections: list[Section] = Field(min_length=1, max_length=12)


class ReportIn(Story):
    status: ReportStatus = ReportStatus.DRAFT


class ReportOut(ReportIn):
    model: str | None
    updated_at: datetime


class GenerateIn(BaseModel):
    language: Literal["pl", "en"] = "pl"
    # rewrite only this section of the saved report; the rest stays as it is
    section: int | None = Field(default=None, ge=0)


class QuotaOut(BaseModel):
    tokens: int
    capacity: int
    next_token_in: int | None = Field(description="Seconds until one more; null when full.")


class GeneratedOut(BaseModel):
    report: ReportOut
    quota: QuotaOut
