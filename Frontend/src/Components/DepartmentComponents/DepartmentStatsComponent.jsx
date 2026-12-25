import { Card, Row, Col } from "react-bootstrap";
import { ArrowDownRight, ArrowUpRight } from "react-bootstrap-icons";
import { useGetDepartmentStats } from "../../Hooks/departmentHooks/useDepartments";
import { useLanguage } from "../../Hooks/useLanguage";

function DepartmentStats({ title, value, percentage, color, vsLastMonthLabel }) {
    const isNegative = String(percentage).startsWith("-");

    return (
        <Card
            className="h-100 themis-card"
            style={{
                borderLeft: `4px solid ${color}`,
                overflow: "hidden"
            }}
        >
            <Card.Header
                className="themis-card-header fs-5 fw-semibold"
                style={{
                    color: color,
                    padding: "18px 20px"
                }}
            >
                {title}
            </Card.Header>

            <Card.Body style={{ padding: "24px 20px" }}>
                <Card.Title
                    style={{
                        color: "var(--text-strong)",
                        fontSize: "2.5rem",
                        fontWeight: "700",
                        marginBottom: "8px"
                    }}
                >
                    {value}
                </Card.Title>

                <Card.Text
                    style={{
                        color: color,
                        fontSize: "0.95rem",
                        marginBottom: 0
                    }}
                >
                    <span className="d-inline-flex align-items-center me-1">
                        {isNegative ? (
                            <ArrowDownRight size={14} aria-hidden="true" />
                        ) : (
                            <ArrowUpRight size={14} aria-hidden="true" />
                        )}
                    </span>
                    <span className="fw-semibold">{percentage}</span>
                    <span style={{ color: "var(--text-muted)", marginLeft: "6px" }}>
                        {vsLastMonthLabel}
                    </span>
                </Card.Text>
            </Card.Body>
        </Card>
    );
}

export default function DepartmentStatsComponent() {
    const { t } = useLanguage();
    const { data: stats, isLoading, isError, error } = useGetDepartmentStats();

    if (isError) {
        return (
            <div className="alert alert-danger">
                {error?.message || t("depts.statsLoadError")}
            </div>
        );
    }

    const departmentData = [
        {
            title: t("depts.statTotal"),
            value: isLoading ? "..." : (stats?.totalDepartments ?? 0),
            percentage: isLoading ? "..." : (stats?.totalDepartmentsChange ?? "0.0%"),
            color: "#0d6efd"
        },
        {
            title: t("depts.statActive"),
            value: isLoading ? "..." : (stats?.activeDepartments ?? 0),
            percentage: isLoading ? "..." : (stats?.activeDepartmentsChange ?? "0.0%"),
            color: "#00c853"
        },
        {
            title: t("depts.statUnused"),
            value: isLoading ? "..." : (stats?.unusedDepartments ?? 0),
            percentage: isLoading ? "..." : (stats?.unusedDepartmentsChange ?? "0.0%"),
            color: "#ffc107"
        }
    ];

    return (
        <Row className="g-4">
            {departmentData.map((item) => (
                <Col key={item.title} xs={12} sm={6} lg={3}>
                    <DepartmentStats {...item} vsLastMonthLabel={t("dashboard.vsLastMonth")} />
                </Col>
            ))}
        </Row>
    );
}
