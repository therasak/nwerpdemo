import Modal from "@components/admin/Modal";
import type {FinalGoodLogData} from "@models/inventory";
import {useRef, useCallback} from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import {FileDownIcon} from "lucide-react";
import type {RootState} from '@store/index';
import {useSelector} from "react-redux";

interface HistoryModalProps {
    isOpen: boolean;
    onClose: () => void;
    data: FinalGoodLogData[] | null;
}


export default function FinalGoodLog({isOpen, onClose, data}: HistoryModalProps) {
    const printRef = useRef<HTMLDivElement>(null);

    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);

    const getBase64FromUrl = async (url: string) => {
        const response = await fetch(url, {mode: "cors"});
        const blob = await response.blob();

        return new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.readAsDataURL(blob);
        });
    };

    // console.log("LOG",data)

    const handleDownloadPDF = useCallback(async () => {
        try {
            console.log("Download Started");

            if (!data || !data.length) {
                console.log("No data");
                return;
            }

            const doc = new jsPDF();
            const productName = data[0]?.productId?.name || "Product";
            const currentStock = data[data.length - 1]?.availableQty ?? 0;

            // Add logo only if available
            if (systemSettings?.company?.siteLogo) {
                try {
                    const base64Logo = await getBase64FromUrl(
                        systemSettings.company.siteLogo
                    );

                    doc.addImage(base64Logo, "PNG", 14, 10, 40, 20);
                } catch (err) {
                    console.error("Logo Error:", err);
                }
            }

            doc.text(`Inventory Log - ${productName}`, 14, 40);
            doc.text(`Current Stock : ${currentStock}`, 14, 48);

            autoTable(doc, {
                startY: 55,
                head: [["Date", "Opening Qty", "Available Qty", "MRIN / Invoice"]],
                body: data.map((log) => [
                    new Date(log.createdAt).toLocaleString(),
                    log.openingQty,
                    log.availableQty,
                    log.invoice?.invoiceNumber || log.mrin?.mrinNumber || "-"
                ])
            });

            doc.save(`Inventory_Log_${productName}.pdf`);

            console.log("PDF Downloaded");

        } catch (error) {
            console.error("PDF Error:", error);
        }
    }, [data, systemSettings]);

    if (!isOpen) return null;

    const productName = data?.[0]?.productId?.name || "-";
    // const currentStock = data?.[data.length - 1]?.availableQty ?? 0;
    let currentStock = 0;
    // const st = data?.forEach(log => {
    //     currentStock = currentStock + log.availableQty
    // })



    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Final Good Log" size="3xl">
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

                    {/* Table */}
                    <div ref={printRef} className="overflow-x-auto rounded-sm shadow border border-gray-200 mt-4">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="bg-gray-50 text-gray-700 border-b">
                                    <th className="px-3 py-2 text-left">Date</th>
                                    <th className="px-3 py-2 text-center">Opening Qty</th>
                                    <th className="px-3 py-2 text-center">Available Qty</th>
                                    <th className="px-3 py-2 text-center">MRIN / Invoice</th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.map((log) => (
                                    <tr key={log._id} className="border-b hover:bg-gray-50">
                                        <td className="px-3 py-2 text-gray-600">
                                            {new Date(log.createdAt).toLocaleString()}
                                        </td>
                                        <td className="px-3 py-2 text-center">
                                            {log.openingQty}
                                        </td>
                                        <td className="px-3 py-2 text-center">
                                            {log.availableQty}
                                        </td>
                                        <td className="px-3 py-2 text-center">
                                            {log?.invoice?.invoiceNumber || log.mrin?.mrinNumber || "-"}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            )}
        </Modal>
    );
}

