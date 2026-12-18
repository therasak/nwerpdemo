// components/admin/IssueSpareModal.tsx
import {useEffect, useState} from "react";
import type {FC} from "react";
import axios from "axios";
import {toast} from "react-toastify";
import {useSelector} from "react-redux";
import type {RootState} from "@store/index";
import Constants from "@constants/api";

interface SpareItem {
    spare: {
        _id: string;
        spareName: string;
        spareCode: string;
        unit?: {name?: string} | null;
    };
    quantity: number;
    issuedQty: number;
}

interface SpareRequestDetail {
    _id: string;
    req_number: string;
    department: string;
    reason: string;
    status: string;
    spares: SpareItem[];
}

interface Props {
    isOpen: boolean;
    onClose: () => void;
    requestId: string | null;
    onSuccess: () => void;
}

const IssueSpareModal: FC<Props> = ({isOpen, onClose, requestId, onSuccess}) => {
    const {token} = useSelector((state: RootState) => state.auth);
    const [loading, setLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [request, setRequest] = useState<SpareRequestDetail | null>(null);
    const [issueQtyMap, setIssueQtyMap] = useState<Record<string, number>>({});

    useEffect(() => {
        if (!isOpen || !requestId) return;
        fetchRequest();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, requestId]);

    const fetchRequest = async () => {
        try {
            setLoading(true);
            const res = await axios.get(
                `${Constants.SPARE_REQUEST_CONTROLLER}/${requestId}`,
                {headers: {Authorization: `Bearer ${token}`}}
            );
            setRequest(res.data.data);
            setIssueQtyMap({});
        } catch (error) {
            console.error("Error fetching spare request:", error);
            toast.error("Failed to load request details.");
        } finally {
            setLoading(false);
        }
    };

    const balanceOf = (item: SpareItem) => item.quantity - (item.issuedQty || 0);

    const handleQtyChange = (spareId: string, value: number, max: number) => {
        const qty = Math.max(0, Math.min(value, max));
        setIssueQtyMap((prev) => ({...prev, [spareId]: qty}));
    };

    const handleSubmit = async () => {
        if (!request) return;

        const payload = Object.entries(issueQtyMap)
            .filter(([, qty]) => qty > 0)
            .map(([spare, issueQty]) => ({spare, issueQty}));

        if (payload.length === 0) {
            toast.error("Enter an issue quantity for at least one spare.");
            return;
        }

        try {
            setSubmitting(true);
            await axios.post(
                `${Constants.SPARE_ISSUE_CONTROLLER}/${request._id}`,
                {spares: payload},
                {headers: {Authorization: `Bearer ${token}`}}
            );
            toast.success("Spares issued successfully.");
            onSuccess();
            onClose();
        } catch (error: any) {
            console.error("Error issuing spares:", error);
            toast.error(error?.response?.data?.message || "Failed to issue spares.");
        } finally {
            setSubmitting(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
            <div className="w-full max-w-2xl rounded-lg bg-white shadow-lg">
                <div className="flex items-center justify-between border-b px-6 py-4">
                    <h2 className="text-lg font-semibold text-gray-950">
                        Issue Spares {request ? `— ${request.req_number}` : ""}
                    </h2>
                    <button
                        onClick={onClose}
                        className="text-gray-500 hover:text-gray-800"
                    >
                        ✕
                    </button>
                </div>

                <div className="max-h-[60vh] overflow-y-auto px-6 py-4">
                    {loading ? (
                        <p className="py-6 text-center text-gray-500">Loading...</p>
                    ) : !request ? (
                        <p className="py-6 text-center text-gray-500">No data.</p>
                    ) : (
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b text-left text-gray-600">
                                    <th className="py-2">Spare</th>
                                    <th className="py-2">Requested</th>
                                    <th className="py-2">Issued</th>
                                    <th className="py-2">Balance</th>
                                    <th className="py-2">Issue Qty</th>
                                </tr>
                            </thead>
                            <tbody>
                                {request.spares.map((item) => {
                                    const balance = balanceOf(item);
                                    const spareId = item.spare._id;
                                    return (
                                        <tr key={spareId} className="border-b last:border-0">
                                            <td className="py-2">
                                                <div className="font-medium text-gray-900">
                                                    {item.spare.spareName}
                                                </div>
                                                <div className="text-xs text-gray-500">
                                                    {item.spare.spareCode}
                                                </div>
                                            </td>
                                            <td className="py-2">{item.quantity}</td>
                                            <td className="py-2">{item.issuedQty || 0}</td>
                                            <td className="py-2">
                                                <span className={balance === 0 ? "text-gray-400" : "text-gray-900"}>
                                                    {balance}
                                                </span>
                                            </td>
                                            <td className="py-2">
                                                <input
                                                    type="number"
                                                    min={0}
                                                    max={balance}
                                                    disabled={balance === 0}
                                                    value={issueQtyMap[spareId] ?? ""}
                                                    onChange={(e) =>
                                                        handleQtyChange(
                                                            spareId,
                                                            Number(e.target.value),
                                                            balance
                                                        )
                                                    }
                                                    className="w-20 rounded-md border border-gray-300 px-2 py-1 text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600 disabled:bg-gray-100"
                                                />
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>

                <div className="flex justify-end gap-3 border-t px-6 py-4">
                    <button
                        onClick={onClose}
                        className="rounded-md border border-gray-300 px-4 py-2 text-gray-700 hover:bg-gray-50"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleSubmit}
                        disabled={submitting || loading || !request}
                        className="rounded-md bg-[#509a6e] px-4 py-2 text-white hover:bg-green-800 disabled:opacity-50"
                    >
                        {submitting ? "Issuing..." : "Issue Spares"}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default IssueSpareModal;