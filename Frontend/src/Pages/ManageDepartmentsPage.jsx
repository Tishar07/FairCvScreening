import NavbarComponent from "../Components/NavbarComponent";
import DepartmentBannerComponent from "../Components/DepartmentComponents/DepartmentBannerComponent";
import DepartmentStatsComponent from "../Components/DepartmentComponents/DepartmentStatsComponent";
import DepartmentTableComponent from "../Components/DepartmentComponents/DepartmentTableComponent";

export default function ManageDepartmentsPage() {
    return (
        <>
            <NavbarComponent />

            <div className="container-fluid px-3">
                <DepartmentBannerComponent />

                <div className="mt-3">
                    <DepartmentStatsComponent />
                </div>

                <div className="container-fluid mt-4">
                    <DepartmentTableComponent />
                </div>
            </div>
        </>
    );
}
