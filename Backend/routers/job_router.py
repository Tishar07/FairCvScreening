from fastapi import APIRouter, Depends, HTTPException, status,Query
from sqlalchemy.orm import Session
from core.database import get_db
from services.job_services import get_jobs,create_job,get_jobDetails,get_job_applications,update_job,delete_job,get_job_all,get_job_skills,get_job_stats
from services.job_ai_services import parse_job_text_and_sync_skills
from services.user_service import get_current_user
from models.User import User
from schemas.job_schema import CreateJobRequest, ParseJobTextRequest
from schemas.job_skill_schema import SkillJobSchema

router = APIRouter(prefix="/jobs", tags=["Jobs"])

@router.get("/get_jobSkills")
def get_jobSkills(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    try:
        skills = get_job_skills(
            db=db,
            created_by=current_user.id
        )

        if not skills:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No skills found for this job"
            )

        return skills

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to get job skills"
        )


@router.get("/get_all_jobs")
def get_all_jobs(db: Session = Depends(get_db),current_user: User = Depends(get_current_user)):
    try:
        jobs = get_job_all(db=db,created_by=User.id)
        return jobs
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to get all jobs"
        )

@router.get("/list_jobs")
def list_jobs(
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
    search: str | None = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    try:
        jobs = get_jobs(
            db=db,
            created_by=current_user.id,
            page=page,
            page_size=page_size,
            search=search,
        )
        return jobs
    except Exception as e:
        print(e)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve jobs"
        )

@router.post("/createJob")
def createJob(
    job: CreateJobRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
    ):
    try:
        newJobCreated = create_job(
            title=job.title,
            description=job.description,
            location=job.location,
            level=job.level,
            numOpenings=job.numOpenings,
            experienceRequired=job.experienceRequired,
            education=job.education,
            departmentId=job.departmentId,
            status=job.status,
            created_by=current_user.id,
            skillsId=job.skillsId,
            db=db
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

@router.get("/get_job_stats")
def get_jobStats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    try:
        stats = get_job_stats(
            created_by=current_user.id,
            db=db
        )
        return stats
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve job stats"
        )


@router.post("/parseJobText")
def parseJobText(
    payload: ParseJobTextRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        return parse_job_text_and_sync_skills(
            raw_text=payload.text,
            created_by=current_user.id,
            db=db,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to parse job text with Gemini: {str(exc)}",
        )


@router.get("/{job_id}/applications")
def getJobApplications(
    job_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    try:
        result = get_job_applications(
            job_id=job_id,
            created_by=current_user.id,
            db=db
        )

        if result is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Job not found"
            )

        return result

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve job applications"
        )


@router.get("/{job_id}")
def getJobDetails(
    job_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    try:
        job = get_jobDetails(
            JobId=job_id,
            created_by=current_user.id,
            db=db
        )

        if job is None:
            raise HTTPException(
                status_code=404,
                detail="Job not found"
            )

        return job

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Error retrieving job"
        )

    
@router.put("/updateJob/{job_id}")
def updateJob(
    job_id: int,
    job: CreateJobRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
    ):
    try:

        updatedJob = update_job(
            job_id= job_id,
            title=job.title,
            description=job.description,
            location=job.location,
            level=job.level,
            numOpenings=job.numOpenings,
            experienceRequired=job.experienceRequired,
            education=job.education,
            departmentId=job.departmentId,
            status=job.status,
            skillsId=job.skillsId,
            created_by=current_user.id,
            db=db
        )
        
        if updatedJob is None :
            raise HTTPException(
                status_code= status.HTTP_404_NOT_FOUND,
                detail="No job was updated !"
            )
        
        return "Job Updated Successfully"
    
    except Exception as e:
        print(f"Error updating job: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )


@router.delete("/deleteJob/{jobId}")
def deleteJob(jobId:int,current_user: User = Depends(get_current_user), db:Session = Depends(get_db)):
    try:
        response = delete_job(jobId,current_user.id,db)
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
