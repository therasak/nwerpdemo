// components/admin/IssueLogModal.tsx
import {useEffect, useState} from "react";
import type {FC} from "react";
import axios from "axios";
import {toast} from "react-toastify";
import {useSelector} from "react-redux";
import type {RootState} from "@store/index";
import Constants from "@constants/api";

interface LogItem {
    spare: {
        _id: string;
        spareName: string;
        spareCode: string;
    };
    issuedQty: number;
}

interface IssueLog {
    _id: string;
    items: LogItem[];
    issuedById?: {
        firstName?: string;
        lastName?: string;
    } | null;
    remarks?: string;
    createdAt: string;
}

interface Props {
    isOpen: boolean;
    onClose: () => void;
    requestId: string | null;
    reqNumber?: string;
}

const IssueLogModal: FC<Props> = ({isOpen, onClose, requestId, reqNumber}) => {
    const {token} = useSelector((state: RootState) => state.auth);
    const [loading, setLoading] = useState(false);
    const [logs, setLogs] = useState<IssueLog[]>([]);

    useEffect(() => {
        if (!isOpen || !requestId) return;
        fetchLogs();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, requestId]);

    const fetchLogs = async () => {
        try {
            setLoading(true);
            const res = await axios.get(
                `${Constants.SPARE_REQUEST_CONTROLLER}/${requestId}/issue-logs`,
                {headers: {Authorization: `Bearer ${token}`}}
            );
            setLogs(res.data.data);
        } catch (error) {
            console.error("Error fetching issue logs:", error);
            toast.error("Failed to load issue log.");
        } finally {
            setLoading(false);
        }
    };

    const formatDate = (dateStr: string) =>
        new Date(dateStr).toLocaleString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
            <div className="w-full max-w-2xl rounded-lg bg-white shadow-lg">
                <div className="flex items-center justify-between border-b px-6 py-4">
                    <h2 className="text-lg font-semibold text-gray-950">
                        Issue Log {reqNumber ? `— ${reqNumber}` : ""}
                    </h2>
                    <button
                        onClick={onClose}
                        className="text-gray-500 hover:text-gray-800"
                    >
                        ✕
                    </button>
                </div>

                <div className="max-h-[65vh] overflow-y-auto px-6 py-4">
                    {loading ? (
                        <p className="py-6 text-center text-gray-500">Loading...</p>
                    ) : logs.length === 0 ? (
                        <p className="py-6 text-center text-gray-500">
                            No issue transactions yet.
                        </p>
                    ) : (
                        <div className="space-y-4">
                            {logs.map((log, idx) => (
                                <div
                                    key={log._id}
                                    className="rounded-md border border-gray-200 p-4"
                                >
                                    <div className="mb-2 flex items-center justify-between text-sm">
                                        <span className="font-medium text-gray-900">
                                            Batch #{logs.length - idx}
                                        </span>
                                        <span className="text-gray-500">
                                            {formatDate(log.createdAt)}
                                        </span>
                                    </div>

                                    <table className="w-full text-sm">
                                        <thead>
                                            <tr className="border-b text-left text-gray-600">
                                                <th className="py-1">Spare</th>
                                                <th className="py-1">Issued Qty</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {log.items.map((item) => (
                                                <tr key={item.spare._id}>
                                                    <td className="py-1">
                                                        <div className="text-gray-900">
                                                            {item.spare.spareName}
                                                        </div>
                                                        <div className="text-xs text-gray-500">
                                                            {item.spare.spareCode}
                                                        </div>
                                                    </td>
                                                    <td className="py-1">
                                                        {item.issuedQty}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>

                                    <div className="mt-2 flex items-center justify-between text-xs text-gray-500">
                                        {/* <span>
                                            Issued by:{" "}
                                            {log.issuedById
                                                ? `${log.issuedById.firstName ?? ""} ${log.issuedById.lastName ?? ""}`.trim() || "—"
                                                : "—"}
                                        </span> */}
                                        {log.remarks && <span>Remarks: {log.remarks}</span>}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div className="flex justify-end border-t px-6 py-4">
                    <button
                        onClick={onClose}
                        className="rounded-md border border-gray-300 px-4 py-2 text-gray-700 hover:bg-gray-50"
                    >
                        Close
                    </button>
                </div>
            </div>
        </div>
    );
};

export default IssueLogModal;