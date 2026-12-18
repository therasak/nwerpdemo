import Modal from "@components/admin/Modal";
import type {ProductInventoryLogs} from "@models/inventory";
import {useRef, useCallback, useMemo} from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import {FileDownIcon, CalendarIcon} from "lucide-react";
import type {RootState} from "@store/index";
import {useSelector} from "react-redux";

interface HistoryModalProps {
    isOpen: boolean;
    onClose: () => void;
    data: ProductInventoryLogs[] | null;
    productName?: string;
    productCode?: string;
}

export default function InventoryLogModal({
    isOpen,
    onClose,
    data,
    productName = "-",
    productCode
}: HistoryModalProps) {

    const printRef = useRef<HTMLDivElement>(null);
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);

    const getBase64FromUrl = async (url: string) => {
        const response = await fetch(url);
        const blob = await response.blob();

        return new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.readAsDataURL(blob);
        });
    };

    const sortedLogs = useMemo(() => {
        if (!data) return [];

        return [...data].sort(
            (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
        );
    }, [data]);

    const currentStock = sortedLogs.length
        ? sortedLogs[sortedLogs.length - 1].balanceStock
        : 0;

    const dateRange = useMemo(() => {
        if (!sortedLogs.length) return null;

        return {
            from: new Date(sortedLogs[0].date),
            to: new Date(sortedLogs[sortedLogs.length - 1].date)
        };
    }, [sortedLogs]);

    const handleDownloadPDF = useCallback(async () => {
        if (!sortedLogs.length || !systemSettings?.company?.siteLogo) return;

        const doc = new jsPDF();

        const base64Logo = await getBase64FromUrl(systemSettings.company.siteLogo);

        doc.addImage(base64Logo, "PNG", 14, 10, 60, 20);

        const pageWidth = doc.internal.pageSize.getWidth();

        doc.setFontSize(16);
        doc.setFont("helvetica", "bold");
        doc.text("Inventory Log", pageWidth / 2, 40, {align: "center"});

        doc.setFontSize(12);
        doc.setFont("helvetica", "normal");
        doc.text(`${productName} - ${productCode}`, 14, 48);

        doc.setFontSize(12);
        doc.text(`Current Stock: ${currentStock}`, 14, 56);

        if (dateRange) {
            doc.setFontSize(10);
            doc.text(`Date From: ${dateRange.from.toLocaleDateString("en-GB")}`, 14, 64);
            doc.text(`Date To: ${dateRange.to.toLocaleDateString("en-GB")}`, 14, 72);
        }

        const tableData = sortedLogs.map((log, index) => [
            index + 1,
            new Date(log.date).toLocaleDateString("en-GB"),
            log.referenceNo,
            log.openingStock,
            log.balanceStock
        ]);

        autoTable(doc, {
            startY: 80,
            head: [["S.No", "Date", "Reference No", "Opening Stock", "Balance Stock"]],
            body: tableData,
            theme: "striped",

            styles: {
                halign: "center",
                valign: "middle"
            },

            headStyles: {
                fillColor: [75, 85, 99],
                halign: "center",
                valign: "middle"
            },

            // For Change the value color
            didParseCell: function (data) {
                if (data.section === "body" && data.column.index === 3) {

                    const log = sortedLogs[data.row.index];

                    if (log.signType === "decrease") {
                        data.cell.styles.textColor = [220, 38, 38];
                    } else {
                        data.cell.styles.textColor = [22, 163, 74];
                    }
                }
            }
        });

        doc.save(`Inventory_Log_${productCode}.pdf`);
    }, [sortedLogs, systemSettings, productName, productCode, currentStock, dateRange]);

    if (!isOpen) return null;

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Inventory Log" size="5xl">
            {!data ? (
                <div className="p-6 text-center text-gray-500">Loading...</div>
            ) : (
                <>
                    <div className="p-4 bg-gray-50 rounded-md border border-gray-200">

                        <div className="flex justify-between items-center mb-4">

                            <div>
                                <div className="font-semibold text-gray-900">
                                    {productName}{" - "}{productCode}
                                </div>

                                <div className="text-sm text-gray-600 mt-1">
                                    Current Stock :
                                    <span className="font-semibold ml-1">
                                        {currentStock}
                                    </span>
                                </div>
                            </div>

                            <button
                                onClick={handleDownloadPDF}
                                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-700 border border-gray-200 rounded-md bg-white hover:bg-gray-50 shadow-sm"
                            >
                                <FileDownIcon size={16} />
                                Download PDF
                            </button>

                        </div>

                        {dateRange && (
                            <div className="flex items-center gap-2 text-sm text-gray-600 border-t pt-2">

                                <CalendarIcon size={16} />

                                <span className="font-medium">
                                    Date Range :
                                </span>

                                <span>
                                    {dateRange.from.toLocaleDateString("en-GB")}
                                </span>

                                <span>—</span>

                                <span>
                                    {dateRange.to.toLocaleDateString("en-GB")}
                                </span>

                                <span className="text-gray-400">
                                    ({sortedLogs.length} entries)
                                </span>

                            </div>
                        )}

                    </div>

                    <div ref={printRef} className="mt-6">

                        <div className="overflow-x-auto rounded-sm shadow border border-gray-200">

                            <table className="w-full text-sm">

                                <thead>

                                    <tr className="bg-gray-50 text-gray-700 border-b">

                                        <th className="px-4 py-3 text-center w-16">
                                            S.No
                                        </th>

                                        <th className="px-4 py-3 text-center">
                                            Date
                                        </th>

                                        <th className="px-4 py-3 text-center">
                                            Reference No
                                        </th>

                                        <th className="px-4 py-3 text-center">
                                            Opening Stock
                                        </th>

                                        <th className="px-4 py-3 text-center">
                                            Balance Stock
                                        </th>
                                        <th className="px-4 py-3 text-center">
                                            Wip Stock
                                        </th>

                                    </tr>

                                </thead>

                                <tbody>

                                    {sortedLogs.length > 0 ? (

                                        sortedLogs.map((log, index) => (

                                            <tr key={index} className="border-b hover:bg-gray-50">

                                                <td className="px-4 py-3 text-center">
                                                    {index + 1}
                                                </td>

                                                <td className="px-4 py-3 text-center">
                                                    {new Date(log.date).toLocaleDateString("en-GB")}
                                                </td>

                                                <td className="px-4 py-3 text-center">
                                                    {log.referenceNo}
                                                </td>

                                                <td className={`px-4 py-3 text-center font-medium ${log.signType === 'decrease' ? "text-red-500" : "text-green-600"}`}>
                                                    {log.openingStock}
                                                </td>

                                                <td className="px-4 py-3 text-center font-medium text-gray-900">
                                                    {log.balanceStock}
                                                </td>
                                                <td className="px-4 py-3 text-center font-medium text-gray-900">
                                                    {log.wipStock}
                                                </td>

                                            </tr>

                                        ))

                                    ) : (

                                        <tr>

                                            <td colSpan={5} className="px-4 py-8 text-center text-gray-500">

                                                No logs found

                                            </td>

                                        </tr>

                                    )}

                                </tbody>

                            </table>

                        </div>

                    </div>
                </>
            )}
        </Modal>
    );
}