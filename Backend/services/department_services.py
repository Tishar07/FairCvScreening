from sqlalchemy.orm import Session
from fastapi import Depends
from core.database import get_db
from sqlalchemy.exc import SQLAlchemyError
from models.Department import Department


def getAll_department(created_by:int,db:Session =Depends(get_db)):
    try:
        departments = db.query(Department).filter(Department.created_by == created_by).all()
        return departments
    except SQLAlchemyError:
        db.rollback()
        raise
