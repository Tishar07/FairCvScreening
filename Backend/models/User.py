from sqlalchemy import Column ,Integer,String,Boolean
from core.database import Base

class User(Base):
    __tablename__= "users"
    id= Column(Integer,primary_key=True)
    username =Column(String)
    email = Column(String)
    role = Column(String)
    google_sub = Column(String, nullable=True)
    google_access_token = Column(String, nullable=True)
    drive_folder_id = Column(String, nullable=True)
    deleted = Column(Boolean, nullable=False, default=False, server_default="false")