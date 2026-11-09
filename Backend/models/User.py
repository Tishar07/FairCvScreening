from sqlalchemy import Column ,Integer,String,Boolean
from core.database import Base

class User(Base):
    __tablename__= "users"
    id= Column(Integer,primary_key=True)
    username =Column(String)
    email = Column(String)
    role = Column(String)
    deleted = Column(Boolean, nullable=False, default=False, server_default="false")