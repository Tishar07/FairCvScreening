from sqlalchemy import Column,Integer,Float,String,Text,DateTime,ForeignKey,Boolean
from core.database import Base
from datetime import datetime, timezone


class Application(Base):
    __tablename__="applications"

    id=Column(Integer,primary_key=True)
    applicant_id = Column(Integer,ForeignKey("applicants.id"),nullable=False)
    job_id = Column(Integer,ForeignKey("jobs.id"),nullable=False)
    cv_id =Column(Integer,ForeignKey("cvs.id"),nullable=False)
    score = Column(Float,nullable=False)
    status = Column(String,nullable=False)
    ai_score = Column(Float, nullable=True)
    ai_status = Column(String, nullable=True)
    ai_explanation = Column(Text, nullable=True)
    created_by =Column(Integer,ForeignKey("users.id"),nullable=False)
    created_at =Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False
    )
    deleted = Column(Boolean, nullable=False, default=False, server_default="false")
    


