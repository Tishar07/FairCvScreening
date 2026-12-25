import { useState } from "react";
import Button from "react-bootstrap/Button";
import ApplicationAddViewEditComponent from "./ApplicationAddViewEditComponent";
import { useLanguage } from "../../Hooks/useLanguage";

export default function ApplicationBannerComponent() {
    const { t } = useLanguage();
    const [showModal, setShowModal] = useState(false);

    return (
        <>
            <div className="fluid-container d-flex align-items-center text-body">
                <div className="fluid-container p-3">
                    <h1 className="h3 fw-bold mb-0">
                        {t("apps.bannerTitle")}
                    </h1>
                </div>

                <Button
                    variant="success"
                    type="button"
                    className="ms-auto flex-shrink-0 fw-semibold"
                    onClick={() => setShowModal(true)}
                >
                    {t("apps.createBtn")}
                </Button>
            </div>

            <ApplicationAddViewEditComponent
                show={showModal}
                handleClose={() => setShowModal(false)}
                isEditView={false}
            />
        </>
    );
}
