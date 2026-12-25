import { useState } from "react";
import Button from "react-bootstrap/Button";
import SkillAddViewEditComponent from "./SkillAddViewEditComponent";
import { useLanguage } from "../../Hooks/useLanguage";

export default function SkillBannerComponent() {
    const { t } = useLanguage();
    const [showModal, setShowModal] = useState(false);

    return (
        <>
            <div className="fluid-container d-flex align-items-center text-body">
                <div className="fluid-container p-3">
                    <div className="h3 fw-bold">
                        {t("skills.bannerTitle")}
                    </div>
                </div>

                <Button
                    variant="success"
                    type="button"
                    className="ms-auto flex-shrink-0 fw-semibold"
                    onClick={() => setShowModal(true)}
                >
                    {t("skills.createBtn")}
                </Button>
            </div>

            <SkillAddViewEditComponent
                show={showModal}
                handleClose={() => setShowModal(false)}
                isEditView={false}
            />
        </>
    );
}
