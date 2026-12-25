import { useState } from "react";
import NavbarComponent from "../Components/NavbarComponent";
import DashboardBannerComponent from "../Components/DashboardComponent/DashboardBannerComponent";
import OverviewComponent from "../Components/DashboardComponent/OverviewComponent";
import PointComponent from "../Components/DashboardComponent/PointComponent";
import DoughnutComponent from "../Components/DashboardComponent/DoughnutComponent";
import TopJobsBarComponent from "../Components/DashboardComponent/TopJobsBarComponent";
import ScoreDistributionComponent from "../Components/DashboardComponent/ScoreDistributionComponent";
import LatestApplicantTableComponent from "../Components/DashboardComponent/LatestApplicantTableComponent";
import BarComponent from "../Components/DashboardComponent/BarComponent";
import { useGetDashboardData } from "../Hooks/dashboardHooks/useDashboard";
import { useLanguage } from "../Hooks/useLanguage";

function DashboardPage() {
    const { t } = useLanguage();
    const [months, setMonths] = useState(6);
    const {
        data: dashboardData,
        isLoading,
        isFetching,
        isError,
        error,
        refetch
    } = useGetDashboardData(months, 5);

    return (
        <>
            <NavbarComponent />

            <main className="container-fluid px-3 pb-4 d-flex flex-column gap-3">
                <DashboardBannerComponent
                    months={months}
                    onMonthsChange={setMonths}
                    onRefresh={() => refetch()}
                    isFetching={isFetching}
                />

                {isError && (
                    <div className="container-fluid">
                        <div className="alert alert-danger mb-0">
                            {error?.message || t("dashboard.loadError")}
                        </div>
                    </div>
                )}

                <div className="container-fluid">
                    <OverviewComponent
                        overview={dashboardData?.overview}
                        isLoading={isLoading}
                    />
                </div>

                <div className="container-fluid mt-2">
                    <div className="row g-4 align-items-stretch">
                        <div className="col-12 col-lg-7">
                            <div style={{ position: "relative", height: "380px", width: "100%" }}>
                                <PointComponent
                                    monthlyApplications={dashboardData?.monthlyApplications}
                                    isLoading={isLoading}
                                />
                            </div>
                        </div>

                        <div className="col-12 col-lg-5">
                            <div style={{ position: "relative", height: "380px", width: "100%" }}>
                                <DoughnutComponent
                                    screeningStatus={dashboardData?.screeningStatus}
                                    isLoading={isLoading}
                                />
                            </div>
                        </div>
                    </div>
                </div>

                <div className="container-fluid mt-2">
                    <div className="row g-4 align-items-stretch">
                        <div className="col-12 col-lg-6">
                            <div style={{ position: "relative", height: "380px", width: "100%" }}>
                                <TopJobsBarComponent
                                    topJobs={dashboardData?.topJobs}
                                    isLoading={isLoading}
                                />
                            </div>
                        </div>

                        <div className="col-12 col-lg-6">
                            <div style={{ position: "relative", height: "380px", width: "100%" }}>
                                <ScoreDistributionComponent
                                    scoreDistribution={dashboardData?.scoreDistribution}
                                    isLoading={isLoading}
                                />
                            </div>
                        </div>
                    </div>
                </div>

                <div className="container-fluid mt-2">
                    <div style={{ position: "relative", height: "380px", width: "100%" }}>
                        <BarComponent
                            applicationsPerDepartment={dashboardData?.applicationsPerDepartment}
                            isLoading={isLoading}
                        />
                    </div>
                </div>

                <div className="container-fluid mt-2">
                    <LatestApplicantTableComponent
                        latestApplicants={dashboardData?.latestApplicants}
                        isLoading={isLoading}
                    />
                </div>
            </main>
        </>
    );
}

export default DashboardPage;
