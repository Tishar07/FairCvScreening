from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware


from routers.user_router import router as user_router
from routers.googleAuth_router import router as googleAuth_router
from routers.skillCalculator_router import router as skillCalculator_router
from routers.job_router import router as Job_router
from routers.chat_router import router as Chat_router
from routers.ocr import router as ocr_router 
from routers.applicant_router import router as applicant_router
from  routers.department_router import router as department_router
from routers.skill_router import router as skill_router
from routers.drive_router import router as drive_router
from routers.dashboard_router import router as dashboard_router
from routers.audit_router import router as audit_router


app = FastAPI()

#python -m uv run uvicorn main:app --reload

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Drive-Auth-Error"],
)

app.include_router(googleAuth_router)
app.include_router(user_router)
app.include_router(skillCalculator_router)
app.include_router(Job_router)
app.include_router(Chat_router)
app.include_router(ocr_router)
app.include_router(applicant_router)
app.include_router(department_router)
app.include_router(skill_router)
app.include_router(drive_router)
app.include_router(dashboard_router)
app.include_router(audit_router)

