import { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { useReactToPrint } from "react-to-print";
import { toast } from "react-toastify";
import { CheckCircle2 } from "lucide-react";
import Constants from "@constants/api";
import type { RootState } from "@store/index";
import type { PurchaseShape } from "@models/purchase";
import useDateFormatter from "@hooks/useDateFormatter";
// import { useCurrencyFormatter } from "@hooks/useCurrencyFormatter";
import LoaderSpinner from "@components/admin/LoaderSpinner";
import DeleteConfirmationModal from "@components/admin/DeleteConfirmationModal";

interface PageFormat {
    _id: string;
    moduleName: string;
    formatNo: string;
    formatDate: string;
    createdAt: string;
    isActive: boolean;
}

const GrnApprovalView: React.FC = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const componentRef = useRef<HTMLDivElement>(null);

    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector(
        (state: RootState) => state.systemSettings,
    );

    const [purchaseData, setPurchaseData] = useState<PurchaseShape>();
    const [loading, setLoading] = useState(false);
    const [pageFormat, setPageFormat] = useState<PageFormat>();
    const [isApproving, setIsApproving] = useState(false);
    const [showApproveModal, setShowApproveModal] = useState(false);

    const { formatDate } = useDateFormatter();
    // const { format } = useCurrencyFormatter();

    useEffect(() => {
        if (id) fetchPurchase(id);
        fetchPageFormat()
    }, [id]);

    const fetchPurchase = async (purchaseId: string) => {
        try {
            setLoading(true);
            const res = await axios.get(
                `${Constants.FETCH_VIEW_GRN_DETAILS_URL}/${purchaseId}`,
                { headers: { Authorization: `Bearer ${token}` } },
            );
            setPurchaseData(res.data.data);
        } finally {
            setLoading(false);
        }
    };

    const fetchPageFormat = async () => {
        try {
            setLoading(true);
            const res = await axios.get(
                `${Constants.GET_FORMAT_BY_MODULE_URL}/GRN`,
                { headers: { Authorization: `Bearer ${token}` } },
            );
            setPageFormat(res.data.data);
        } finally {
            setLoading(false);
        }
    };

    const handleApprove = async () => {
        if (!id) return;
        try {
            setIsApproving(true);
            await axios.put(
                `${Constants.APPROVE_GRN_URL}/${id}`,
                {},
                { headers: { Authorization: `Bearer ${token}` } },
            );
            setPurchaseData((prev) => prev ? { ...prev, grnApproval: true } : prev);
            toast.success("GRN approved successfully");
            setShowApproveModal(false);
            navigate('/admin/grn-approvals')
        } catch (error) {
            console.error("Error approving GRN:", error);
            toast.error("Failed to approve GRN");
        } finally {
            setIsApproving(false);
        }
    };

    const handlePrint = useReactToPrint({
        contentRef: componentRef,
        documentTitle: "GRN",
        pageStyle: `
            @page { size: auto; margin: 10mm; font-weight: 600; }
            body { -webkit-print-color-adjust: exact; }
        `,
    });

    if (loading || !purchaseData) {
        return (
            <div className="flex justify-center items-center h-64">
                <LoaderSpinner />
            </div>
        );
    }

    return (
        <>
            {/* ACTION BUTTONS */}
            <div className="flex justify-end gap-2 mb-2">
                <button
                    onClick={handlePrint}
                    className="bg-purple-600 text-white px-3 py-1 rounded"
                >
                    Print / Save PDF
                </button>
                <button
                    onClick={() => navigate("/admin/grn-approvals")}
                    className="bg-gray-200 px-3 py-1 rounded"
                >
                    Back
                </button>
            </div>

            {/* PRINT AREA */}
            <div ref={componentRef} className="text-xs text-gray-900">
                {/* HEADER */}
                <div className=" border-gray-500">
                    <div className="border border-gray-500">
                        {/* COMPANY */}
                        <div className="p-2 flex items-center justify-between">
                            <img
                                src={systemSettings?.company.siteLogo}
                                className="w-28"
                            />
                            <span className="font-bold">GRN(GOODS RECEIPT NOTE)</span>
                            <span></span>
                        </div>
                    </div>
                </div>

                {/* BILL TO / SHIP TO */}
                <div className="grid grid-cols-8 ">
                    <p className="border-l px-1 border-gray-500">Bill of entry NO. Date</p>
                    <b className="border-l px-1 border-gray-500 col-span-2">{purchaseData.billOfEntry ?? "-"}</b>
                    <p className="border-l px-1 border-gray-500">P.O No.</p>
                    <b className="border-l px-1 border-gray-500">{purchaseData.purchaseOrderId ?? "-"}</b>
                    <p className="border-l px-1 border-gray-500"></p>
                    <p className="border-l px-1 border-gray-500">GRN No.</p>
                    <b className="border-x px-1 border-gray-500">{purchaseData.grnNumber ?? "-"}</b>

                    {/* Second row */}
                    <p className="border-l px-1 border-t border-gray-500">Supplier</p>
                    <b className="border-l px-1 border-t border-gray-500 uppercase col-span-2">{purchaseData.billTo.supplier_name ?? "-"}</b>
                    <p className="border-l px-1 border-t border-gray-500">Invoice No / Date</p>
                    <b className="border-l px-1 border-t border-gray-500">{purchaseData.invoiceNumber ?? "-"}</b>
                    <p className="border-l px-1 border-t border-gray-500">{purchaseData.invoiceDate ? formatDate(purchaseData.invoiceDate, systemSettings?.dateFormat.format || 'd-m-Y') : ""}</p>
                    <p className="border-l px-1 border-t border-gray-500">GRN Date</p>
                    <b className="border-x border-t px-1 border-gray-500">{formatDate(purchaseData.grnDate, systemSettings?.dateFormat.format || 'd-m-Y')}</b>

                </div>

                {/* ITEMS TABLE */}
                <table className="w-full border border-gray-500">
                    <thead>
                        <tr className="bg-gray-100 border-b border-gray-500 ">
                            <th className="border-r border-gray-950 p-1 italic" colSpan={8}>STORES</th>
                            <th className="border-r border-gray-500 p-1 italic" colSpan={6}>INCOMING QUALITY</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr className="bg-gray-100 border-b border-gray-500">
                            <th className="border-r border-gray-500 p-1 w-10" align="left">SI No.</th>
                            <th className="border-r border-gray-500 p-2">Manufacturer Name</th>
                            <th className="border-r border-gray-500 p-2">Part No.</th>
                            <th className="border-r border-gray-500 p-2">Description</th>
                            <th className="border-r border-gray-500 p-2">Invoice Qty</th>
                            <th className="border-r border-gray-500 p-2">UOM</th>
                            <th className="border-r border-gray-500 p-2">Qty Received</th>
                            <th className="border-r border-gray-950 p-2 w-10" align="left">Stores Person</th>

                            <th className="border-r border-gray-500 p-2">IIR NO</th>
                            <th className="border-r border-gray-500 p-2">Qty Accepted</th>
                            <th className="border-r border-gray-500 p-2">Qty Rejected</th>
                            <th className="border-r border-gray-500 p-2">Reason for Rejection</th>
                            <th className="border-r border-gray-500 p-2">IQC Signature</th>
                            <th className="border-r border-gray-500 p-2">Remarks</th>
                        </tr>
                        {purchaseData.items.map((item, i) => (
                            <tr key={i} className="border-b border-gray-500">
                                <td className="border-r border-gray-500 p-2">{i + 1}</td>
                                <td className="border-r border-gray-500 p-2">{item.manufacturer || "-"}</td>
                                <td className="border-r border-gray-500 p-2">{item.code}</td>
                                <td className="border-r border-gray-500 p-2">{item.description}</td>
                                <td className="border-r border-gray-500 p-2">{item.qty}</td>
                                <td className="border-r border-gray-500 p-2">{item.unit}</td>
                                <td className="border-r border-gray-500 p-2">{item.qtyReceived}</td>
                                <td className="border-r border-gray-950 p-2">{purchaseData?.createdBy?.name}</td>

                                <td className="border-r border-gray-500 p-2">
                                    {item?.iir?.iirNumber || ''}
                                </td>

                                <td className="border-r border-gray-500 p-2">
                                    {item?.iir?.iirNumber
                                        ? (item?.iir?.acceptedQty ?? '-')
                                        : ''}
                                </td>

                                <td className="border-r border-gray-500 p-2">
                                    {item?.iir?.iirNumber
                                        ? (item?.iir?.rejectedQty ?? '-')
                                        : ''}
                                </td>

                                <td className="border-r border-gray-500 p-2">
                                    {item?.iir?.iirNumber
                                        ? (item?.iir?.iirRemarks || '-')
                                        : ''}
                                </td>

                                <td className="border-r border-gray-500 p-2">
                                    &nbsp;
                                </td>

                                <td className="border-r border-gray-500 p-2">
                                    {item?.iir?.iirNumber
                                        ? (purchaseData?.grnRemarks || '-')
                                        : ''}
                                </td>
                            </tr>
                        ))}

                        {Array.from({
                            length: Math.max(0, 7 - purchaseData.items.length),
                        }).map((_, i) => (
                            <tr key={`empty-${i}`} className="border-b border-gray-500">
                                <td className="border-r border-gray-500 p-2">&nbsp;</td>
                                <td className="border-r border-gray-500 p-2">&nbsp;</td>
                                <td className="border-r border-gray-500 p-2">&nbsp;</td>
                                <td className="border-r border-gray-500 p-2">&nbsp;</td>
                                <td className="border-r border-gray-500 p-2">&nbsp;</td>
                                <td className="border-r border-gray-500 p-2">&nbsp;</td>
                                <td className="border-r border-gray-500 p-2">&nbsp;</td>
                                <td className="border-r border-gray-950 p-2">&nbsp;</td>

                                <td className="border-r border-gray-500 p-2">&nbsp;</td>
                                <td className="border-r border-gray-500 p-2">&nbsp;</td>
                                <td className="border-r border-gray-500 p-2">&nbsp;</td>
                                <td className="border-r border-gray-500 p-2">&nbsp;</td>
                                <td className="border-r border-gray-500 p-2">&nbsp;</td>
                                <td className="border-r border-gray-500 p-2">&nbsp;</td>
                            </tr>
                        ))}
                    </tbody>
                    <tfoot>
                        <tr className="border-b border-gray-500 ">
                            <th className="border-r border-gray-500 text-xs" colSpan={4}>STORES</th>
                            <th className="border-r border-gray-500 text-xs" colSpan={7}>QUALITY</th>
                            <th className="border-r border-gray-500 text-xs" colSpan={3}>ACCOUNTS</th>
                        </tr>
                        <tr className="border-b border-gray-500 ">
                            <th className="border-r border-gray-500 text-sm p-3" colSpan={4}>&nbsp;</th>
                            <th className="border-r border-gray-500 text-sm p-3" colSpan={7}>&nbsp;</th>
                            <th className="border-r border-gray-500 text-sm p-3" colSpan={3}>&nbsp;</th>
                        </tr>
                        <tr className="border-b border-gray-500">
                            <th className="text-[10px] text-left pl-2 py-0.5" colSpan={14}>
                                FORMAT NUMBER: {pageFormat?.formatNo} dt:{" "}
                                {pageFormat?.formatDate
                                    ? new Date(pageFormat.formatDate).toLocaleDateString("en-GB")
                                    : ""}
                            </th>
                        </tr>
                    </tfoot>
                </table>

                <div className="mt-2">
                    {purchaseData.grnApproval ? (
                        <span className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-green-100 text-green-700 font-medium">
                            <CheckCircle2 size={16} />
                            Approved
                        </span>
                    ) : (
                        <button
                            onClick={() => setShowApproveModal(true)}
                            disabled={isApproving}
                            className="px-3 py-2 rounded-xl bg-yellow-300 hover:bg-yellow-400 font-medium text-gray-900 disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                            {isApproving ? "Approving..." : "Approve"}
                        </button>
                    )}
                </div>

                <DeleteConfirmationModal
                    isOpen={showApproveModal}
                    onClose={() => setShowApproveModal(false)}
                    onConfirm={handleApprove}
                    isDeleting={isApproving}
                    title="Confirm GRN Approval"
                    message={`Are you sure you want to approve GRN #${purchaseData.grnNumber}? This action cannot be undone.`}
                />

                
            </div>
        </>
    );
};

export default GrnApprovalView;