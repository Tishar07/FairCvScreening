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

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend
);

export default function BarComponent() {
  const { chartColors } = useTheme();

  const data = {
    labels: [
      "Engineering",
      "Human Resources",
      "Finance",
      "Operations",
      "Marketing"
    ],

    datasets: [
      {
        label: "Applications",
        data: [45, 28, 36, 19, 32],

        backgroundColor: "#22C55E",
        hoverBackgroundColor: "#4ADE80",

        borderRadius: 6,
        borderSkipped: false,
        barPercentage: 0.65,
        categoryPercentage: 0.8
      }
    ]
  };

  const options = {
    indexAxis: "y",

    responsive: true,
    maintainAspectRatio: false,

    plugins: {
      title: {
        display: true,
        text: "Applications per Department",
        color: chartColors.title,
        font: {
          size: 18,
          weight: "600"
        },
        padding: {
          bottom: 24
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
          precision: 0,
          stepSize: 10
        },

        title: {
          display: true,
          text: "Number of Applications",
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
  };

  return (
    <div className="themis-chart-card">
      <Bar data={data} options={options} />
    </div>
  );
}
