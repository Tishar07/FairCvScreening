from typing import Optional
from pydantic import BaseModel


class OverviewData(BaseModel):
    totalApplicants: int
    totalApplicantsChange: str
    totalApplications: int
    activeJobs: int
    activeJobsChange: str
    totalOpenings: int
    shortlistedCount: int
    shortlistedChange: str
    averageMatchScore: float
    averageMatchScoreChange: str


class MonthlyApplicationPoint(BaseModel):
    month: str
    label: str
    total: int
    shortlisted: int
    rejected: int
    pending: int


class ScreeningStatusData(BaseModel):
    total: int
    shortlisted: int
    rejected: int
    pending: int


class DepartmentApplicationsPoint(BaseModel):
    departmentId: int
    departmentName: str
    applicationsCount: int
    shortlistedCount: int
    activeJobsCount: int


class ScoreDistributionBucket(BaseModel):
    range: str
    count: int


class TopJobApplicationsPoint(BaseModel):
    jobId: int
    title: str
    status: str
    numOpenings: int
    applicationsCount: int
    shortlistedCount: int
    pendingCount: int
    rejectedCount: int
    avgScore: float


class LatestApplicantItem(BaseModel):
    applicationId: int
    applicantId: int
    jobId: int
    jobTitle: str
    name: str
    email: str
    score: float
    status: str
    createdAt: Optional[str] = None


class DashboardDataResponse(BaseModel):
    overview: OverviewData
    monthlyApplications: list[MonthlyApplicationPoint]
    screeningStatus: ScreeningStatusData
    applicationsPerDepartment: list[DepartmentApplicationsPoint]
    scoreDistribution: list[ScoreDistributionBucket]
    topJobs: list[TopJobApplicationsPoint]
    latestApplicants: list[LatestApplicantItem]
