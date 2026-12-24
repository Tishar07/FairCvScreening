from sqlalchemy import Column,Integer,Float,String,DateTime,ForeignKey,Boolean
from core.database import Base
from datetime import datetime, timezone

class Job(Base):
    __tablename__="jobs"

    id= Column(Integer,primary_key=True)
    title = Column(String,nullable=False)
    description = Column(String)
    location=Column(String,nullable=False)
    level =Column(String,nullable=False)
    numOpenings =Column(Integer,nullable=False)
    experienceRequired = Column(Float)
    education = Column(String, nullable=True)
    departmentId = Column(Integer,ForeignKey("departments.id"),nullable=False)
    status =Column(String,nullable=False)
    created_by =Column(Integer,ForeignKey("users.id"),nullable=False)
    created_at =Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False
    )
    deleted = Column(Boolean, nullable=False, default=False, server_default="false")
    

