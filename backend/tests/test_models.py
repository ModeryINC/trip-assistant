import uuid

import pytest
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Entry, Like, Trip, TripStatus, TripVisibility, User


def make_user(db: Session, email: str = "ala@example.com") -> User:
    user = User(email=email, password_hash="hash", display_name="Ala")
    db.add(user)
    db.flush()
    return user


def make_trip(db: Session, owner: User, **fields: object) -> Trip:
    trip = Trip(owner_id=owner.id, title="Bieszczady", **fields)
    db.add(trip)
    db.flush()
    return trip


def test_new_trip_defaults_to_private_and_active(db: Session) -> None:
    trip = make_trip(db, make_user(db))

    assert trip.visibility is TripVisibility.PRIVATE
    assert trip.status is TripStatus.ACTIVE
    assert trip.share_token is None
    assert trip.created_at is not None


def test_email_is_unique(db: Session) -> None:
    make_user(db)
    with pytest.raises(IntegrityError):
        make_user(db)


def test_share_token_is_unique(db: Session) -> None:
    owner = make_user(db)
    make_trip(db, owner, share_token="same")
    with pytest.raises(IntegrityError):
        make_trip(db, owner, share_token="same")


def test_entry_client_id_is_unique_within_a_trip(db: Session) -> None:
    trip = make_trip(db, make_user(db))
    client_id = uuid.uuid4()
    db.add(Entry(trip_id=trip.id, client_id=client_id, title="a", lat=49.1, lng=22.5))
    db.flush()
    db.add(Entry(trip_id=trip.id, client_id=client_id, title="b", lat=49.1, lng=22.5))
    with pytest.raises(IntegrityError):
        db.flush()


def test_entry_requires_an_existing_trip(db: Session) -> None:
    db.add(Entry(trip_id=uuid.uuid4(), client_id=uuid.uuid4(), title="x"))
    with pytest.raises(IntegrityError):
        db.flush()


def test_deleting_a_trip_removes_its_entries(db: Session) -> None:
    trip = make_trip(db, make_user(db))
    db.add(Entry(trip_id=trip.id, client_id=uuid.uuid4(), title="x", tags=["las"]))
    db.flush()

    db.delete(trip)
    db.flush()

    assert db.query(Entry).count() == 0


def test_a_user_likes_a_trip_once(db: Session) -> None:
    user = make_user(db)
    trip = make_trip(db, user)
    db.add(Like(user_id=user.id, trip_id=trip.id))
    db.flush()
    db.add(Like(user_id=user.id, trip_id=trip.id))
    with pytest.raises(IntegrityError):
        db.flush()
