from sqlalchemy.orm import Session
from fastapi import Depends
from core.database import get_db
from models.Applicant import Applicant
from models.Application import Application
from models.Cv import Cv
from models.Job import Job
from models.User import User
from typing import Any, Optional
from sqlalchemy.exc import SQLAlchemyError


def create_applicant(
    firstName:str,
    lastName:str,
    email:str,
    phone:str,
    created_by:int,
    jobId:int,
    parsed_text:dict[str,Any],
    score: float,
    status:str,
    db:Session=Depends(get_db)
    ):
    try:
        existingApplicant = (
            db.query(Applicant)
            .join(Application, Application.applicant_id == Applicant.id)
            .join(Job,Job.id == Application.job_id)
            .filter(
                Applicant.email == email,
                Job.id == jobId,
                Applicant.deleted == False,
                Job.deleted == False
            )
            .first()
        )

        if existingApplicant is not None :
            return {"message":"Applicant already made application to job specified"}
            
        newApplicant = Applicant(
            firstName=firstName, lastName=lastName,
            email=email, phone=phone,
            created_by=created_by
        )

        db.add(newApplicant)
        db.flush()

        newCv = Cv(
            applicant_id = newApplicant.id, file_url ="TBC",
            parsed_text=parsed_text, created_by =created_by,
        )
        db.add(newCv)
        db.flush()

        newApplication = Application(
            applicant_id = newApplicant.id , job_id =jobId ,
            cv_id =newCv.id, score= score,
            status = status , created_by = created_by)
        
        db.add(newApplication)
        db.commit()
        db.refresh(newApplication)

        return newApplication

    except SQLAlchemyError:
        db.rollback()
        raise

def update_applicant(
    applicationId :int,
    applicantId: int,
    firstName: str,
    lastName: str,
    email: str,
    phone: str,
    parsed_text: dict[str, Any],
    created_by: int,
    status: Optional[str] = None,
    db: Session = Depends(get_db)
):
    try:
        applicant = (
            db.query(Applicant)
            .filter(
                Applicant.id == applicantId,
                Applicant.created_by == created_by,
                Applicant.deleted ==False
            )
            .first()
        )

        if applicant is None:
            return None

        application = (
            db.query(Application)
            .filter(
                Application.id == applicationId,
                Application.applicant_id == applicantId,
                Application.created_by == created_by,
                Application.deleted == False
            )
            .first()
        )

        if application is None:
            return None

        # Update applicant
        applicant.firstName = firstName
        applicant.lastName = lastName
        applicant.email = email
        applicant.phone = phone

        # Update application status if provided
        if status is not None and status.strip():
            application.status = status.strip()

        # Update CV
        if parsed_text:
            cv = (
                db.query(Cv)
                .filter(
                    Cv.id == application.cv_id,
                    Cv.created_by == created_by,
                    Cv.deleted == False
                )
                .first()
            )
            if cv is not None:
                cv.parsed_text = parsed_text
                db.flush()
                db.refresh(cv)

        db.commit()
        db.refresh(applicant)
        db.refresh(application)
        
        return {
            "message": "Applicant updated successfully",
            "applicant": applicant,
            "application": application
        }

    except SQLAlchemyError:
        db.rollback()
        raise



def get_applicantDetails(applicationId:int , db:Session =Depends(get_db)):
    try:

        applicationDetails = (
            db.query(Application)
            .filter(
                Application.id == applicationId,
                Application.deleted == False
            )
            .first()
        )

        if applicationDetails is None:
            return None
        
        cvDetails = (
            db.query(Cv)
            .filter(
                Cv.id == applicationDetails.cv_id,
                Cv.deleted == False
            )
            .first()
        )
        applicantDetails = (
            db.query(Applicant)
            .filter(Applicant.id == applicationDetails.applicant_id, Applicant.deleted == False)
            .first()
        )
        jobDetails = (
            db.query(Job)
            .filter(Job.id == applicationDetails.job_id, Job.deleted == False)
            .first()
        )

        return{
            "applicationDetails": applicationDetails,
            "CvDetails": cvDetails,
            "applicantDetails": applicantDetails,
            "jobDetails": {
                "id": jobDetails.id,
                "title": jobDetails.title
            } if jobDetails else None
        }
    
    except SQLAlchemyError:
        db.rollback()
        raise

def list_applications(skip:int=0,limit:int=10,db:Session=Depends(get_db)):
    try:
        rows = (
            db.query(Application, Applicant, Job.title)
            .join(Applicant, Application.applicant_id == Applicant.id)
            .join(Job, Application.job_id == Job.id)
            .filter(
                Application.deleted == False,
                Applicant.deleted == False,
                Job.deleted == False
            )
            .order_by(Application.created_at.desc())
            .offset(skip)
            .limit(limit + 1)
            .all()
        )

        has_more = len(rows) > limit
        rows = rows[:limit]

        items = [
            {
                "id": application.id,
                "applicant_id": application.applicant_id,
                "job_id": application.job_id,
                "cv_id": application.cv_id,
                "score": application.score,
                "status": application.status,
                "created_by": application.created_by,
                "created_at": application.created_at,
                "firstName": applicant.firstName,
                "lastName": applicant.lastName,
                "email": applicant.email,
                "phone": applicant.phone,
                "jobTitle": job_title,
            }
            for application, applicant, job_title in rows
        ]

        total = (
            db.query(Application)
            .join(Applicant, Application.applicant_id == Applicant.id)
            .join(Job, Application.job_id == Job.id)
            .filter(
                Application.deleted == False,
                Applicant.deleted == False,
                Job.deleted == False
            )
            .count()
        )

        return {
            "items" : items,
            "has_more" : has_more,
            "next_skip" : skip + len(items),
            "total": total
        }
    
    except SQLAlchemyError:
        raise


def delete_applicant(applicantId:int ,created_by:int , db:Session = Depends(get_db)):
    try:
        applicationsFound = True
        cvFound = True

        isDeletedApplicant = (
            db.query(Applicant)
            .filter(
                Applicant.id == applicantId,
                Applicant.deleted == False,
                Applicant.created_by == created_by
            )
            .first()
        )
        
        if isDeletedApplicant is None:
            return None
        
        isDeletedApplications = (
            db.query(Application)
            .filter(
                Application.applicant_id == applicantId,
                Application.created_by == created_by,
                Application.deleted == False
            )
            .all()
        )

        isDeletedCv = (
            db.query(Cv)
            .filter(
                Cv.applicant_id == applicantId,
                Cv.created_by == created_by,
                Cv.deleted == False
            )
            .all()
        )

        isDeletedApplicant.deleted = True

        if not isDeletedApplications:
            applicationsFound = False
        else:
            for applications in isDeletedApplications:
                applications.deleted = True

        if not isDeletedCv:
            cvFound = False
        else:
            for cv in isDeletedCv:
                cv.deleted = True

        db.commit()
        
        if not applicationsFound and not cvFound:
            return{
                "message":"No cv and applications of applicant was found to delete but applicant has been deleted"
            }
        if applicationsFound and not cvFound:
            return{
                "message":"No cv of applicant was found to delete but applicant and applications has been deleted"
            }
        
        if not applicationsFound and cvFound:
            return{
                "message":"No applications of applicant were found to delete but applicant and Cv has been deleted"
            }
        return {"message":"All applicant data has been deleted"}
                    
    except SQLAlchemyError:
        db.rollback()
        raise
    

    


