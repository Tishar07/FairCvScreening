import { useState } from "react";
import Button from "react-bootstrap/Button";
import DepartmentAddViewEditComponent from "./DepartmentAddViewEditComponent";
import { useLanguage } from "../../Hooks/useLanguage";

export default function DepartmentBannerComponent() {
    const { t } = useLanguage();
    const [showModal, setShowModal] = useState(false);

    return (
        <>
            <div className="fluid-container d-flex align-items-center text-body">
                <div className="fluid-container p-3">
                    <div className="h3 fw-bold">
                        {t("depts.bannerTitle")}
                    </div>
                </div>

                <Button
                    variant="success"
                    type="button"
                    className="ms-auto flex-shrink-0 fw-semibold"
                    onClick={() => setShowModal(true)}
                >
                    {t("depts.createBtn")}
                </Button>
            </div>

            <DepartmentAddViewEditComponent
                show={showModal}
                handleClose={() => setShowModal(false)}
                isEditView={false}
            />
        </>
    );
}
