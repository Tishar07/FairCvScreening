import NavbarComponent from "../Components/NavbarComponent";
import ApplicationBannerComponent from "../Components/ApplicationComponents/ApplicationBannerComponent";
import ApplicationStatsComponent from "../Components/ApplicationComponents/ApplicationStatsComponent";
import ApplicationTableComponent from "../Components/ApplicationComponents/ApplicationTableComponent";

export default function ManageApplicationsPage() {
    return (
        <>
            <NavbarComponent />

            <main className="container-fluid px-3">
                <ApplicationBannerComponent />

                <div className="mt-3">
                    <ApplicationStatsComponent />
                </div>

                <div className="container-fluid mt-4">
                    <ApplicationTableComponent />
                </div>
            </main>
        </>
    );
}
