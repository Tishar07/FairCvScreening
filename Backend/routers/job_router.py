from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from core.database import get_db
from services.job_services import get_jobs,create_job,get_jobDetails,update_job,delete_job
from services.user_service import get_current_user
from models.User import User
from schemas.job_schema import CreateJobRequest

router = APIRouter(prefix="/jobs", tags=["Jobs"])

@router.get("/list_jobs")
def list_jobs(db: Session = Depends(get_db) , current_user: User=Depends(get_current_user)):
    try:
        jobs = get_jobs(db)
        return jobs
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrive jobs"
        )

@router.post("/createJob")
def createJob(
    job: CreateJobRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
    ):
    try:
        newJobCreated = create_job(
            job.title,
            job.description,
            job.location,
            job.level,
            job.numOpenings,
            job.experienceRequired,
            job.department,
            job.status,
            job.skillsId,
            db=db,
            created_by=current_user.id
        )
        if newJobCreated is None:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE ,
                detail="Could not create job !"
            )
        return "Job Successfully Created"
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed service to create job"
        )

@router.post("/getJobDetails")    
def getJobDetails(JobId:int ,created_by:int, db: Session =Depends(get_db)):
    try:
        job = get_jobDetails(JobId=JobId,created_by=created_by,db=db)
        if job is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Job detail not found !"
            )
        
        return job
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Error in getting job"
        )
    
@router.post("/updateJob")
def updateJob(
    job_id: int,
    title: str,
    description: str,
    location: str,
    level: str,
    numOpenings: int,
    experienceRequired: float,
    department: str,
    status: str,
    skillsId: list[int],
    db: Session = Depends(get_db)
    ):
    try:

        updatedJob = update_job(
            job_id,
            title,
            description,
            location,
            level,
            numOpenings,
            experienceRequired,
            department,
            status,
            skillsId,
            db=db
        )
        
        if updatedJob is None :
            raise HTTPException(
                status_code= status.HTTP_404_NOT_FOUND,
                detail="No job was updated !"
            )
        
        return "Job Updated Successfully"
    
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Error in updating job details"
        )


@router.post("/deleteJob")
def deleteJob(JobId:int,created_by:int, db:Session = Depends(get_db)):
    try:
        response = delete_job(JobId,created_by,db)
        if response is None:
            raise HTTPException(
                status_code= status.HTTP_404_NOT_FOUND,
                detail="No job deleted !"
            )
        return response
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Error in deleting job"
        )        
