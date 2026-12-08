import NavbarComponent from "../Components/NavbarComponent"
import JobBannerComponent from "../Components/JobComponents/JobBannerComponent"
import JobStatsComponent from "../Components/JobComponents/JobStatsComponent"
import JobTableComponent from "../Components/JobComponents/JobTableComponent"
export default function ManageJobPage(){
return(
    <>
    <NavbarComponent/>
    
    <div className="container-fluid px-3">

        <JobBannerComponent />

        <div className="mt-3">
            <JobStatsComponent />
        </div>

        <div className="container-fluid mt-4">
           <JobTableComponent/>
        </div>

    </div>

    </>
)
}