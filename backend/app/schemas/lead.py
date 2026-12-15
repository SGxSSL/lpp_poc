# app/schemas/lead.py
from pydantic import BaseModel, EmailStr, computed_field
from datetime import date, datetime
from typing import Optional

from app.services.lead_scorer import priority_for


class LeadBase(BaseModel):
    name: Optional[str] = None
    email: Optional[EmailStr] = None
    phone: Optional[str] = None
    credit_score: Optional[int] = None
    interest_level: Optional[int] = None
    last_contact_date: Optional[date] = None
    source: Optional[str] = None
    status: Optional[str] = None
    lead_type: Optional[str] = None


class LeadCreate(LeadBase):
    pass


class LeadUpdate(LeadBase):
    pass


class LeadOut(LeadBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True


class LeadListItem(LeadOut):
    lead_score: Optional[float] = None
    officer_name: Optional[str] = None
    calls_waiting: int = 0

    @computed_field
    @property
    def priority(self) -> Optional[str]:
        return priority_for(self.lead_score)
