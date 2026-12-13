import NavbarComponent from "../Components/NavbarComponent";
import SkillBannerComponent from "../Components/SkillComponents/SkillBannerComponent";
import SkillStatsComponent from "../Components/SkillComponents/SkillStatsComponent";
import SkillTableComponent from "../Components/SkillComponents/SkillTableComponent";

export default function ManageSkillsPage() {
    return (
        <>
            <NavbarComponent />

            <div className="container-fluid px-3">
                <SkillBannerComponent />

                <div className="mt-3">
                    <SkillStatsComponent />
                </div>

                <div className="container-fluid mt-4">
                    <SkillTableComponent />
                </div>
            </div>
        </>
    );
}
