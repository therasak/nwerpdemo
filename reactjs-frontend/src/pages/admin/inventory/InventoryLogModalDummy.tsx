import Modal from "@components/admin/Modal";
import type { InventoryLogData, QuantityLog, GroupedGrnData } from "@models/inventory";
import { useRef, useCallback, useState } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { FileDownIcon, ChevronDown, ChevronUp, HistoryIcon, PackageMinus } from "lucide-react";
import type { RootState } from '@store/index';
import { useSelector } from "react-redux";
import axios from "axios";
import Constants from "@constants/api";

interface HistoryModalProps {
    isOpen: boolean;
    onClose: () => void;
    data: InventoryLogData[] | null;
    productName?: string;
}

interface GrnHistoryData {
    grnDetails: any;
    initialQty: number;
    currentQty: number;
    totalDecreased: number;
    decreaseHistory: QuantityLog[];
}

export default function InventoryLogModalDummy({ isOpen, onClose, data, productName = "-" }: HistoryModalProps) {
    const printRef = useRef<HTMLDivElement>(null);
    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);

    const [expandedGrn, setExpandedGrn] = useState<string | null>(null);
    const [grnHistory, setGrnHistory] = useState<Record<string, GrnHistoryData>>({});
    const [loadingGrn, setLoadingGrn] = useState<string | null>(null);

    const getBase64FromUrl = async (url: string) => {
        const response = await fetch(url, { mode: "cors" });
        const blob = await response.blob();
        return new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.readAsDataURL(blob);
        });
    };

    const handleDownloadPDF = useCallback(async () => {
        if (!data || !data.length || !systemSettings?.company?.siteLogo) return;

        const doc = new jsPDF();

        const currentStock = data.reduce((sum, log) => sum + (log.availableQty || 0), 0);

        const base64Logo = await getBase64FromUrl(
            systemSettings.company.siteLogo
        );

        const imageY = 10;
        const imageHeight = 20;
        doc.addImage(base64Logo, "JPG", 14, imageY, 60, imageHeight);

        // Product Info Header
        doc.setFontSize(16);
        doc.text(
            `Inventory Log - ${productName}`,
            14,
            imageY + imageHeight + 10
        );

        doc.setFontSize(12);
        doc.text(
            `Current Stock: ${currentStock}`,
            14,
            imageY + imageHeight + 18
        );

        let yPosition = imageY + imageHeight + 25;

        // Group logs by GRN
        const groupedByGrn = data?.reduce((acc, log) => {
            const grnId = log.grnId?._id || 'unknown';
            if (!acc[grnId]) {
                acc[grnId] = {
                    grnNumber: log.grnId?.grnNumber || 'Unknown GRN',
                    grnDate: log.grnId?.grnDate || '',
                    // availableQty: log.availableQty || 0,
                    // initialQty: log.initialQty || log.openingQty || 0,
                    availableQty: 0,
                    initialQty: 0,
                    quantityLogs: []
                };
            }

            // Sum opening qty
            acc[grnId].initialQty += log.openingQty || log.initialQty || 0;

            // Sum available qty
            acc[grnId].availableQty += log.availableQty || 0;

            // Aggregate quantity logs
            // if (log.quantityLogs && log.quantityLogs.length > 0) {
            //     acc[grnId].quantityLogs = [
            //         ...acc[grnId].quantityLogs,
            //         ...log.quantityLogs
            //     ];
            // }

            // Merge quantity logs
            if (log.quantityLogs && log.quantityLogs.length > 0) {
                acc[grnId].quantityLogs.push(...log.quantityLogs);
            }

            return acc;
        }, {} as Record<string, any>);

        // Loop through each GRN and create sections
        for (const [_grnId, grnGroup] of Object.entries(groupedByGrn || {})) {
            // Check if yPosition is near bottom, add new page if needed
            if (yPosition > 250) {
                doc.addPage();
                yPosition = 20;
            }

            // Filter decrease logs
            const decreaseLogs = grnGroup.quantityLogs
                .filter((log: QuantityLog) => log.newQty < log.previousQty)
                .sort((a: QuantityLog, b: QuantityLog) =>
                    new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
                );

            const totalDecreased = decreaseLogs.reduce((sum: number, log: QuantityLog) =>
                sum + (Math.abs(log.changedQty) || 0), 0
            );

            // GRN Header
            doc.setFontSize(14);
            doc.setFont('helvetica', 'bold');
            doc.text(`GRN #${grnGroup.grnNumber}`, 14, yPosition);

            doc.setFontSize(10);
            doc.setFont('helvetica', 'normal');
            if (grnGroup.grnDate) {
                doc.text(`Date: ${new Date(grnGroup.grnDate).toLocaleDateString()}`, 14, yPosition + 5);
            }
            doc.text(`Opening Quantity: ${grnGroup.initialQty}`, 14, yPosition + 10);
            doc.text(`Current Quantity: ${grnGroup.availableQty}`, 14, yPosition + 15);
            if (totalDecreased > 0) {
                doc.text(`Total Decreased: ${totalDecreased}`, 14, yPosition + 20);
            }

            yPosition += 25;

            // Decrease History Table for this GRN
            if (decreaseLogs.length > 0) {
                const tableData = decreaseLogs.map((log: QuantityLog) => [
                    new Date(log.timestamp).toLocaleString(),
                    log.previousQty?.toString() || "-",
                    log.changedQty?.toString() || "-",
                    log.newQty?.toString() || "-"
                ]);

                autoTable(doc, {
                    startY: yPosition,
                    head: [['Date', 'Previous Qty', 'Decreased Qty', 'New Qty']],
                    body: tableData,
                    theme: 'striped',
                    headStyles: { fillColor: [75, 85, 99] },
                    columnStyles: {
                        0: { cellWidth: 60 },
                        1: { cellWidth: 30, halign: 'center' },
                        2: { cellWidth: 30, halign: 'center' },
                        3: { cellWidth: 30, halign: 'center' }
                    }
                });

                // @ts-ignore - autoTable adds lastAutoTable
                yPosition = doc.lastAutoTable.finalY + 15;
            } else {
                doc.setFontSize(10);
                doc.setTextColor(100, 100, 100);
                doc.text('No decrease history found for this GRN', 14, yPosition);
                doc.setTextColor(0, 0, 0);
                yPosition += 10;
            }

            // Add spacing between GRNs
            yPosition += 10;
        }

        doc.save(`Inventory_Log_${productName.replace(/\s+/g, '_')}.pdf`);
    }, [data, systemSettings, productName]);

    const fetchGrnHistory = async (grnId: string) => {
        console.log(grnId)
        if (grnHistory[grnId]) {
            setExpandedGrn(expandedGrn === grnId ? null : grnId);
            return;
        }

        try {
            setLoadingGrn(grnId);
            const response = await axios.get(
                `${Constants.GET_DECREASED_GRN_HISTORY_URL}/${grnId}`,
                { headers: { 'Authorization': `Bearer ${token}` } }
            );

            setGrnHistory(prev => ({
                ...prev,
                [grnId]: response.data.data
            }));
            setExpandedGrn(grnId);
        } catch (error) {
            console.error("Error fetching GRN history:", error);
        } finally {
            setLoadingGrn(null);
        }
    };

    const handleGrnClick = (grnId: string) => {
        fetchGrnHistory(grnId);
    };

    if (!isOpen) return null;

    // Group logs by GRN with proper typing
    const groupedByGrn = data?.reduce((acc, log) => {
        const grnId = log.grnId?._id || 'unknown';
        const productId = typeof log.productId === 'object'
            ? log.productId?._id
            : log.productId;

        if (!acc[grnId]) {
            acc[grnId] = {
                grnId: grnId,   // store real id
                grnNumber: log.grnId?.grnNumber || 'Unknown GRN',
                grnDate: log.grnId?.grnDate || '',
                logs: [],
                productId: productId || '',
                availableQty: 0,
                initialQty: 0,
                quantityLogs: []
            };
        }

        acc[grnId].logs.push(log);

        // SUM opening quantities
        acc[grnId].initialQty += log.openingQty || log.initialQty || 0;

        // SUM available quantities
        acc[grnId].availableQty += log.availableQty || 0;

        // Aggregate quantity logs
        // if (log.quantityLogs && log.quantityLogs.length > 0) {
        //     acc[grnId].quantityLogs = [
        //         ...acc[grnId].quantityLogs,
        //         ...log.quantityLogs
        //     ];
        // }

        // Merge quantity logs
        if (log.quantityLogs && log.quantityLogs.length > 0) {
            acc[grnId].quantityLogs.push(...log.quantityLogs);
        }

        // Update available quantity to the most recent
        if (log.availableQty !== undefined) {
            acc[grnId].availableQty = log.availableQty;
        }

        return acc;
    }, {} as Record<string, GroupedGrnData>);

    // Safely get product name
    // const firstLog = data?.[0];
    // const productName = firstLog && typeof firstLog.productId === 'object' && firstLog.productId?.productId
    //     ? firstLog.productId.productId.name || "-"
    //     : "-";

    const currentStock = data?.reduce((sum, log) => sum + (log.availableQty || 0), 0) || 0;

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Inventory Log" size="5xl">
            {!data ? (
                <div className="p-6 text-center text-gray-500">Loading...</div>
            ) : (
                <>
                    {/* Product Info */}
                    <div className="p-4 bg-gray-50 rounded-md border border-gray-200">
                        <div className="flex justify-between items-center">
                            <div>
                                <div className="font-semibold text-gray-950 capitalize">
                                    {productName}
                                </div>
                                <div className="text-sm text-gray-600 mt-1">
                                    Current Stock: <span className="font-semibold">{currentStock}</span>
                                </div>
                            </div>
                            <button
                                onClick={handleDownloadPDF}
                                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-700 border border-gray-200 rounded-md bg-white hover:bg-gray-50 shadow-sm"
                            >
                                <FileDownIcon size={16} className="text-gray-500" />
                                Download PDF
                            </button>
                        </div>
                    </div>

                    {/* Accordion for GRNs */}
                    <div ref={printRef} className="mt-4 space-y-2">
                        {Object.values(groupedByGrn || {}).map((grnGroup) => {
                            const isExpanded = expandedGrn === grnGroup.grnId;
                            const isLoading = loadingGrn === grnGroup.grnId;

                            // Calculate decrease logs from quantityLogs
                            const decreaseLogs = grnGroup.quantityLogs
                                .filter(log => log.newQty < log.previousQty)
                                .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

                            const totalDecreased = decreaseLogs.reduce((sum, log) => sum + (log.changedQty || 0), 0);

                            return (
                                <div key={grnGroup.grnId} className="border border-gray-200 rounded-md overflow-hidden">
                                    {/* GRN Header - Clickable */}
                                    <div
                                        onClick={() => handleGrnClick(grnGroup.grnId)}
                                        className="flex items-center justify-between p-3 bg-gray-50 hover:bg-gray-100 cursor-pointer transition-colors"
                                    >
                                        <div className="flex items-center gap-3">
                                            <PackageMinus size={18} className="text-gray-500" />
                                            <div>
                                                <span className="font-medium text-gray-900">
                                                    GRN #{grnGroup.grnNumber}
                                                </span>
                                                {grnGroup.grnDate && (
                                                    <span className="ml-2 text-sm text-gray-500">
                                                        {new Date(grnGroup.grnDate).toLocaleDateString("en-IN")}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-3 text-sm">
                                            <span className="text-sm text-gray-600">
                                                Opening: {grnGroup.initialQty}
                                            </span>

                                            {decreaseLogs.length > 0 && (
                                                <>
                                                    <span className="text-gray-400">|</span>
                                                    <span className="text-sm text-gray-600">
                                                        Decreased: {totalDecreased} units
                                                    </span>
                                                </>
                                            )}

                                            <span className="text-gray-400">|</span>

                                            <span className="text-sm font-medium text-gray-700">
                                                Current: {grnGroup.availableQty}
                                            </span>
                                            {isLoading ? (
                                                <div className="w-5 h-5 border-2 border-gray-300 border-t-gray-600 rounded-full animate-spin" />
                                            ) : (
                                                isExpanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />
                                            )}
                                        </div>
                                    </div>

                                    {/* Accordion Content - Decrease History */}
                                    {isExpanded && (
                                        <div className="p-4 bg-white border-t border-gray-200">

                                            {/* Decrease History Table */}
                                            <h4 className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-2">
                                                <HistoryIcon size={16} />
                                                Decrease History
                                            </h4>
                                            <div className="overflow-x-auto rounded-sm border border-gray-200">
                                                <table className="w-full text-sm">
                                                    <thead>
                                                        <tr className="bg-gray-50 text-gray-700 border-b">
                                                            <th className="px-3 py-2 text-left">Date</th>
                                                            <th className="px-3 py-2 text-center">Reference No</th>
                                                            <th className="px-3 py-2 text-center">Previous Qty</th>
                                                            <th className="px-3 py-2 text-center">Decreased Qty</th>
                                                            <th className="px-3 py-2 text-center">New Qty</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {decreaseLogs.length > 0 ? (
                                                            decreaseLogs.map((log, index) => (
                                                                <tr key={index} className="border-b hover:bg-gray-50">
                                                                    <td className="px-3 py-2 text-gray-600">
                                                                        {new Date(log.timestamp).toLocaleString("en-IN")}
                                                                    </td>
                                                                    <td className="px-3 py-2 text-center">
                                                                        {log?.referenceNo || "-"}
                                                                    </td>
                                                                    <td className="px-3 py-2 text-center">
                                                                        {log.previousQty}
                                                                    </td>
                                                                    <td className="px-3 py-2 text-center font-medium text-red-600">
                                                                        -{log.changedQty}
                                                                    </td>
                                                                    <td className="px-3 py-2 text-center font-medium text-green-600">
                                                                        {log.newQty}
                                                                    </td>
                                                                </tr>
                                                            ))
                                                        ) : (
                                                            <tr>
                                                                <td colSpan={6} className="px-3 py-4 text-center text-gray-500">
                                                                    No decrease history found for this GRN
                                                                </td>
                                                            </tr>
                                                        )}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>

                    {/* Original Table (for backward compatibility) */}
                    {data.length > 0 && (
                        <div className="mt-6">
                            <h4 className="text-sm font-medium text-gray-700 mb-2">All Logs</h4>
                            <div className="overflow-x-auto rounded-sm shadow border border-gray-200">
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="bg-gray-50 text-gray-700 border-b">
                                            <th className="px-3 py-2 text-left">Date</th>
                                            <th className="px-3 py-2 text-center">Opening Qty</th>
                                            <th className="px-3 py-2 text-center">Available Qty</th>
                                            <th className="px-3 py-2 text-center">GRN</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {data.map((log) => {
                                            return (
                                                <tr key={log._id} className="border-b hover:bg-gray-50">
                                                    <td className="px-3 py-2 text-gray-600">
                                                        {new Date(log.createdAt).toLocaleString('en-IN')}
                                                    </td>
                                                    <td className="px-3 py-2 text-center">
                                                        {log.openingQty}
                                                    </td>
                                                    <td className="px-3 py-2 text-center">
                                                        {log?.availableQty}
                                                    </td>
                                                    <td className="px-3 py-2 text-center">
                                                        GRN #{log.grnId?.grnNumber || "-"}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </>
            )}
        </Modal>
    );
}