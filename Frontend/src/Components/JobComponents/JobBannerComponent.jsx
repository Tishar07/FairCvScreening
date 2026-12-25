import { useState } from 'react';
import Button from 'react-bootstrap/Button';
import JobAddViewEditComponent from './JobAddViewEditComponent';
import { useLanguage } from '../../Hooks/useLanguage';

export default function JobBannerComponent() {
    const { t } = useLanguage();
    const [showModal, setShowModal] = useState(false);

    return (
        <>
            <div className="fluid-container d-flex align-items-center text-body">

                <div className="fluid-container p-3">
                    <div className="h3 fw-bold">
                        {t("jobs.bannerTitle")}
                    </div>
                </div>

                <Button
                    variant="success"
                    className="ms-auto flex-shrink-0 fw-semibold"
                    onClick={() => setShowModal(true)}
                >
                    {t("jobs.createBtn")}
                </Button>

            </div>

            <JobAddViewEditComponent
                show={showModal}
                handleClose={() => setShowModal(false)}
                isEditView={false}
            />
        </>
    );
}