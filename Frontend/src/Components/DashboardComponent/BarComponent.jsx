import { useMemo } from "react";
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    BarElement,
    Title,
    Tooltip,
    Legend
} from "chart.js";
import { Bar } from "react-chartjs-2";
import { useTheme } from "../../Hooks/useTheme";
import { useLanguage } from "../../Hooks/useLanguage";

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

export default function BarComponent({
    applicationsPerDepartment = [],
    isLoading = false
}) {
    const { chartColors } = useTheme();
    const { t } = useLanguage();

    const data = useMemo(
        () => ({
            labels: applicationsPerDepartment.map((dept) => dept.departmentName),
            datasets: [
                {
                    label: t("dashboard.totalApplications"),
                    data: applicationsPerDepartment.map((dept) => dept.applicationsCount),
                    backgroundColor: "#3B82F6",
                    hoverBackgroundColor: "#60A5FA",
                    borderRadius: 6,
                    borderSkipped: false,
                    barPercentage: 0.7,
                    categoryPercentage: 0.8
                },
                {
                    label: t("status.Shortlisted"),
                    data: applicationsPerDepartment.map((dept) => dept.shortlistedCount),
                    backgroundColor: "#22C55E",
                    hoverBackgroundColor: "#4ADE80",
                    borderRadius: 6,
                    borderSkipped: false,
                    barPercentage: 0.7,
                    categoryPercentage: 0.8
                }
            ]
        }),
        [applicationsPerDepartment, t]
    );

    const options = useMemo(
        () => ({
            indexAxis: "y",
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                title: {
                    display: true,
                    text: t("dashboard.deptBarTitle"),
                    color: chartColors.title,
                    font: {
                        size: 18,
                        weight: "600"
                    },
                    padding: {
                        bottom: 18
                    }
                },
                legend: {
                    position: "top",
                    labels: {
                        color: chartColors.text,
                        usePointStyle: true,
                        pointStyle: "circle",
                        boxWidth: 8,
                        padding: 16,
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
                    padding: 12,
                    cornerRadius: 8,
                    displayColors: true
                }
            },
            scales: {
                x: {
                    beginAtZero: true,
                    ticks: {
                        color: chartColors.text,
                        precision: 0
                    },
                    title: {
                        display: true,
                        text: t("dashboard.numApplications"),
                        color: chartColors.text
                    },
                    grid: {
                        color: chartColors.grid
                    },
                    border: {
                        display: false
                    }
                },
                y: {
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
                }
            }
        }),
        [chartColors, t]
    );

    return (
        <div className="themis-chart-card d-flex flex-column" style={{ height: "100%" }}>
            {isLoading ? (
                <div className="m-auto" style={{ color: "var(--text-muted)" }}>
                    {t("dashboard.loadingDeptBar")}
                </div>
            ) : applicationsPerDepartment.length === 0 ? (
                <div className="m-auto text-center" style={{ color: "var(--text-muted)" }}>
                    <i className="bi bi-building fs-3 d-block mb-2" aria-hidden="true"></i>
                    {t("dashboard.noDeptBar")}
                </div>
            ) : (
                <div className="flex-grow-1" style={{ position: "relative", minHeight: 0 }}>
                    <Bar data={data} options={options} />
                </div>
            )}
        </div>
    );
}
