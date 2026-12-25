import { useMemo } from "react";
import Row from "react-bootstrap/Row";
import Col from "react-bootstrap/Col";
import Spinner from "react-bootstrap/Spinner";
import {
    Chart as ChartJS,
    ArcElement,
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Filler,
    Title,
    Tooltip,
    Legend
} from "chart.js";
import { Pie, Line } from "react-chartjs-2";
import { useTheme } from "../../Hooks/useTheme";
import { useLanguage } from "../../Hooks/useLanguage";

ChartJS.register(
    ArcElement,
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Filler,
    Title,
    Tooltip,
    Legend
);

export default function JobFormStatsPanel({
    stats,
    isLoading = false,
    isError = false,
    error = null
}) {
    const { chartColors } = useTheme();
    const { t } = useLanguage();

    const total = stats?.total ?? 0;
    const pending = stats?.pending ?? 0;
    const shortlisted = stats?.shortlisted ?? 0;
    const rejected = stats?.rejected ?? 0;
    const monthlyApplications = useMemo(
        () => stats?.monthlyApplications ?? [],
        [stats?.monthlyApplications]
    );

    const pieData = useMemo(
        () => ({
            labels: [t("status.Pending"), t("status.Shortlisted"), t("status.Rejected")],
            datasets: [
                {
                    label: t("dashboard.applicants"),
                    data: [pending, shortlisted, rejected],
                    backgroundColor: ["#FACC15", "#22C55E", "#EF4444"],
                    borderColor: chartColors.doughnutBorder,
                    borderWidth: 2,
                    hoverOffset: 8
                }
            ]
        }),
        [pending, shortlisted, rejected, chartColors.doughnutBorder, t]
    );

    const pieOptions = useMemo(
        () => ({
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                title: {
                    display: true,
                    text: t("jobs.chartStatusTitle"),
                    color: chartColors.title,
                    font: {
                        size: 16,
                        weight: "600"
                    },
                    padding: {
                        bottom: 14
                    }
                },
                legend: {
                    position: "bottom",
                    labels: {
                        color: chartColors.text,
                        padding: 14,
                        usePointStyle: true,
                        pointStyle: "circle",
                        boxWidth: 8,
                        font: {
                            size: 12
                        }
                    }
                },
                tooltip: {
                    backgroundColor: chartColors.tooltipBg,
                    titleColor: chartColors.tooltipTitle,
                    bodyColor: chartColors.tooltipBody,
                    borderColor: chartColors.tooltipBorder,
                    borderWidth: 1,
                    padding: 10,
                    cornerRadius: 8,
                    callbacks: {
                        label: (context) => {
                            const value = Number(context.raw ?? 0);
                            const pct = total > 0 ? ((value / total) * 100).toFixed(1) : "0.0";
                            return ` ${context.label}: ${value} (${pct}%)`;
                        }
                    }
                }
            }
        }),
        [chartColors, total, t]
    );

    const lineData = useMemo(
        () => ({
            labels: monthlyApplications.map((item) => item.label),
            datasets: [
                {
                    label: t("jobs.chartApplicantsAxis"),
                    data: monthlyApplications.map((item) => item.count),
                    borderColor: "#3B82F6",
                    borderWidth: 3,
                    tension: 0.35,
                    pointBackgroundColor: "#3B82F6",
                    pointBorderColor: chartColors.pointBorder,
                    pointBorderWidth: 2,
                    pointRadius: 5,
                    pointHoverRadius: 8,
                    pointHoverBackgroundColor: "#60A5FA",
                    pointHoverBorderColor: chartColors.pointHoverBorder,
                    fill: true,
                    backgroundColor: "rgba(59, 130, 246, 0.12)"
                }
            ]
        }),
        [monthlyApplications, chartColors.pointBorder, chartColors.pointHoverBorder, t]
    );

    const lineOptions = useMemo(
        () => ({
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                title: {
                    display: true,
                    text: t("jobs.chartMonthlyTitle"),
                    color: chartColors.title,
                    font: {
                        size: 16,
                        weight: "600"
                    },
                    padding: {
                        bottom: 14
                    }
                },
                legend: {
                    position: "top",
                    labels: {
                        color: chartColors.text,
                        usePointStyle: true,
                        pointStyle: "circle",
                        boxWidth: 8,
                        padding: 12
                    }
                },
                tooltip: {
                    backgroundColor: chartColors.tooltipBg,
                    titleColor: chartColors.tooltipTitle,
                    bodyColor: chartColors.tooltipBody,
                    borderColor: chartColors.tooltipBorder,
                    borderWidth: 1,
                    padding: 10,
                    cornerRadius: 8
                }
            },
            scales: {
                x: {
                    title: {
                        display: true,
                        text: t("jobs.chartMonthAxis"),
                        color: chartColors.text
                    },
                    ticks: {
                        color: chartColors.text,
                        font: {
                            size: 12
                        }
                    },
                    grid: {
                        display: false
                    },
                    border: {
                        display: false
                    }
                },
                y: {
                    beginAtZero: true,
                    title: {
                        display: true,
                        text: t("jobs.chartApplicantsAxis"),
                        color: chartColors.text
                    },
                    ticks: {
                        color: chartColors.text,
                        precision: 0
                    },
                    grid: {
                        color: chartColors.grid
                    },
                    border: {
                        display: false
                    }
                }
            }
        }),
        [chartColors, t]
    );

    if (isLoading) {
        return (
            <div className="py-5 text-center text-muted">
                <Spinner animation="border" size="sm" className="me-2" />
                {t("jobs.statsPanelLoading")}
            </div>
        );
    }

    if (isError) {
        return (
            <div className="alert alert-danger mb-0">
                {error?.message || t("jobs.statsPanelError")}
            </div>
        );
    }

    const kpis = [
        { label: t("jobs.kpiTotalApplied"), value: total, color: "#3B82F6" },
        { label: t("status.Pending"), value: pending, color: "#FACC15" },
        { label: t("status.Shortlisted"), value: shortlisted, color: "#22C55E" },
        { label: t("status.Rejected"), value: rejected, color: "#EF4444" }
    ];

    const monthlySummary =
        monthlyApplications.length > 0
            ? monthlyApplications.map((m) => `${m.label}: ${m.count}`).join(", ")
            : "No monthly application data";

    return (
        <div>
            <div className="job-form-kpi-grid">
                {kpis.map((kpi) => (
                    <div
                        key={kpi.label}
                        className="job-form-kpi-card"
                        style={{ borderLeftColor: kpi.color }}
                    >
                        <div className="job-form-kpi-label">{kpi.label}</div>
                        <div className="job-form-kpi-value">{kpi.value}</div>
                    </div>
                ))}
            </div>

            <Row className="g-3">
                <Col xs={12} lg={5}>
                    <figure className="job-form-chart-card m-0">
                        <figcaption className="visually-hidden">
                            Pie chart of application statuses: Pending {pending}, Shortlisted{" "}
                            {shortlisted}, Rejected {rejected}.
                        </figcaption>
                        {total > 0 ? (
                            <div className="job-form-chart-canvas-wrap">
                                <Pie data={pieData} options={pieOptions} />
                            </div>
                        ) : (
                            <div className="job-form-chart-empty">
                                <i className="bi bi-pie-chart fs-3" aria-hidden="true"></i>
                                <span>{t("jobs.noStatusData")}</span>
                            </div>
                        )}
                    </figure>
                </Col>

                <Col xs={12} lg={7}>
                    <figure className="job-form-chart-card m-0">
                        <figcaption className="visually-hidden">
                            Line chart of applicants applied by month: {monthlySummary}.
                        </figcaption>
                        {monthlyApplications.length > 0 ? (
                            <div className="job-form-chart-canvas-wrap">
                                <Line data={lineData} options={lineOptions} />
                            </div>
                        ) : (
                            <div className="job-form-chart-empty">
                                <i className="bi bi-graph-up fs-3" aria-hidden="true"></i>
                                <span>{t("jobs.noMonthlyData")}</span>
                            </div>
                        )}
                    </figure>
                </Col>
            </Row>
        </div>
    );
}
