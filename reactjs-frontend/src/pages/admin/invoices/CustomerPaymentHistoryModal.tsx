import { useEffect, useState, type FC } from "react";
import { X, Clock, Calendar, CreditCard, User, FileText } from "lucide-react";
import axios from "axios";
import { useSelector } from "react-redux";
import type { RootState } from "@store/index";
import Constants from "@constants/api";
import LoaderSpinner from "@components/admin/LoaderSpinner";
import useDateFormatter from "@hooks/useDateFormatter";
import { useCurrencyFormatter } from "@hooks/useCurrencyFormatter";
import PaymentModeBadge from "@components/admin/PaymentModeBadge";
import { BiMoneyWithdraw } from "react-icons/bi";

interface PaymentHistory {
    id: string;
    paymentId: string;
    amount: number;
    paymentDate: string;
    paymentMode: {
        name: string;
        slug: string;
        status: string;
    };
    sourceType: string;
    referenceNumber?: string;
    notes?: string;
    createdAt: string;
    createdBy?: {
        id: string;
        name: string;
    };
}

interface InvoiceInfo {
    id: string;
    invoiceNumber: string;
    customerName: string;
    totalAmount: number;
}

interface PaymentHistoryModalProps {
    isOpen: boolean;
    onClose: () => void;
    invoiceId: string;
    invoiceNumber?: string;
    customerName?: string;
}

const CustomerPaymentHistoryModal: FC<PaymentHistoryModalProps> = ({
    isOpen,
    onClose,
    invoiceId,
    invoiceNumber,
    customerName,
}) => {
    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
    const [payments, setPayments] = useState<PaymentHistory[]>([]);
    const [summary, setSummary] = useState<any>(null);
    const [invoiceInfo, setInvoiceInfo] = useState<InvoiceInfo | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const { formatDate } = useDateFormatter();
    const { format } = useCurrencyFormatter();

    useEffect(() => {
        if (isOpen && invoiceId) {
            fetchPaymentHistory();
        }
    }, [isOpen, invoiceId]);

    const fetchPaymentHistory = async () => {
        try {
            setIsLoading(true);
            const response = await axios.get(
                `${Constants.GET_PAYMENT_HISTORY_BY_INVOICE_URL}/${invoiceId}`,
                {
                    headers: { Authorization: `Bearer ${token}` }
                }
            );

            const data = response.data.data;
            setPayments(data.payments || []);
            setSummary(data.summary || null);
            setInvoiceInfo(data.invoice || null);
        } catch (error) {
            console.error("Error fetching payment history:", error);
        } finally {
            setIsLoading(false);
        }
    };

    if (!isOpen) return null;

    const getPaymentMethodDisplay = (payment: PaymentHistory) => {
        if (payment.sourceType === "PETTY_CASH") {
            return "PETTY CASH";
        }
        return payment.paymentMode?.name || "N/A";
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
            {/* Overlay */}
            <div
                className="absolute inset-0 bg-black/40 backdrop-blur-sm"
                onClick={onClose}
            />

            {/* Modal */}
            <div className="relative bg-white rounded-lg shadow-xl w-full max-w-4xl max-h-[90vh] overflow-hidden z-10">
                {/* Header */}
                <div className="flex justify-between items-center p-6 border-b border-gray-200 bg-linear-to-r from-purple-50 to-white">
                    <div>
                        <h2 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
                            <CreditCard size={20} className="text-purple-600" />
                            Payment History
                        </h2>
                        {invoiceInfo ? (
                            <div className="mt-2 space-y-1">
                                <p className="text-sm text-gray-600 flex items-center gap-2">
                                    <FileText size={14} className="text-gray-400" />
                                    Invoice #{invoiceInfo.invoiceNumber}
                                </p>
                                <p className="text-sm text-gray-600 flex items-center gap-2">
                                    <User size={14} className="text-gray-400" />
                                    Customer: {invoiceInfo.customerName}
                                </p>
                                {/* <p className="text-sm text-gray-600">
                                    Total Invoice Amount: <span className="font-semibold">
                                        {systemSettings?.currency?.symbol}{format(invoiceInfo.totalAmount)}
                                    </span>
                                </p> */}
                            </div>
                        ) : (
                            invoiceNumber && (
                                <p className="text-sm text-gray-500 mt-1">
                                    Invoice #{invoiceNumber}
                                </p>
                            )
                        )}
                        {customerName && !invoiceInfo && (
                            <p className="text-sm text-gray-500">
                                Customer: {customerName}
                            </p>
                        )}
                    </div>
                    <button
                        onClick={onClose}
                        className="text-gray-400 hover:text-gray-600 transition-colors"
                    >
                        <X size={24} />
                    </button>
                </div>

                {/* Summary Cards */}
                {summary && summary.totalPayments > 0 && (
                    <div className="p-6 bg-gray-50 border-b border-gray-200">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div className="bg-white rounded-lg p-4 shadow-sm">
                                <div className="flex items-center gap-2 text-gray-600 mb-2">
                                    <BiMoneyWithdraw size={18} />
                                    <span className="text-sm font-medium">Total Paid</span>
                                </div>
                                <p className="text-2xl font-bold">
                                    {summary?.currency?.symbol}{format(summary.totalAmount || 0)}
                                </p>
                            </div>

                            <div className="bg-white rounded-lg p-4 shadow-sm">
                                <div className="flex items-center gap-2 text-gray-600 mb-2">
                                    <BiMoneyWithdraw size={18} />
                                    <span className="text-sm font-medium">Total Pay Value</span>
                                </div>
                                <p className="text-2xl font-bold">
                                    {systemSettings?.currency?.symbol}{format(summary.totalPayValue || 0)}
                                </p>
                            </div>

                            <div className="bg-white rounded-lg p-4 shadow-sm">
                                <div className="flex items-center gap-2 text-gray-600 mb-2">
                                    <Clock size={18} />
                                    <span className="text-sm font-medium">Total Payments</span>
                                </div>
                                <p className="text-2xl font-bold text-gray-900">
                                    {summary.totalPayments || 0}
                                </p>
                            </div>

                            {/* <div className="bg-white rounded-lg p-4 shadow-sm">
                                <div className="flex items-center gap-2 text-gray-600 mb-2">
                                    <Calendar size={18} className="text-purple-600" />
                                    <span className="text-sm font-medium">First Payment</span>
                                </div>
                                <p className="text-sm font-medium text-gray-900">
                                    {summary.firstPaymentDate
                                        ? formatDate(summary.firstPaymentDate, systemSettings?.dateFormat.format || 'd-m-Y')
                                        : 'N/A'}
                                </p>
                            </div>

                            <div className="bg-white rounded-lg p-4 shadow-sm">
                                <div className="flex items-center gap-2 text-gray-600 mb-2">
                                    <Calendar size={18} className="text-orange-600" />
                                    <span className="text-sm font-medium">Last Payment</span>
                                </div>
                                <p className="text-sm font-medium text-gray-900">
                                    {summary.lastPaymentDate
                                        ? formatDate(summary.lastPaymentDate, systemSettings?.dateFormat.format || 'd-m-Y')
                                        : 'No payments yet'}
                                </p>
                            </div> */}
                        </div>
                    </div>
                )}

                {/* Payment List */}
                <div className="overflow-y-auto max-h-[calc(90vh-320px)] p-6">
                    {isLoading ? (
                        <div className="flex justify-center py-8">
                            <LoaderSpinner />
                        </div>
                    ) : payments.length === 0 ? (
                        <div className="text-center py-12">
                            <div className="inline-flex items-center justify-center w-16 h-16 bg-gray-100 rounded-full mb-4">
                                <CreditCard size={32} className="text-gray-400" />
                            </div>
                            <p className="text-gray-500 text-lg">No payment records found</p>
                            <p className="text-gray-400 text-sm mt-1">This invoice has no payment transactions yet</p>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {payments.map((payment, _index) => (
                                <div
                                    key={payment.id}
                                    className="border border-gray-200 rounded-lg p-4 hover:shadow-md transition-all duration-200 hover:border-purple-200"
                                >
                                    <div className="flex justify-between items-center mb-3">
                                        <div>
                                            <p className="font-semibold text-gray-900">
                                                Payment #{payment.paymentId}
                                            </p>
                                            {/* <span className="text-xs text-gray-400">
                                                {index === 0 && summary?.totalPayments > 1 && (
                                                    <span className="bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
                                                        Most Recent
                                                    </span>
                                                )}
                                            </span> */}
                                            <div className="flex items-center gap-2 mt-1">
                                                <Calendar size={14} className="text-gray-400" />
                                                <span className="text-sm text-gray-600">
                                                    {formatDate(payment.paymentDate, systemSettings?.dateFormat.format || 'd-m-Y')}
                                                </span>
                                            </div>
                                        </div>

                                        <PaymentModeBadge mode={getPaymentMethodDisplay(payment)} />

                                        <p className="text-xl font-bold text-green-600">
                                            {summary?.currency?.symbol}{format(payment.amount)}
                                        </p>
                                    </div>

                                    {payment.notes && (
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3 pt-3 border-t border-gray-100">
                                            {/* <div>
                                                <p className="text-xs text-gray-500 mb-1">Payment Source</p>
                                                <p className="text-sm text-gray-700 capitalize font-medium">
                                                    {payment.sourceType || 'N/A'}
                                                </p>
                                            </div> */}
                                            {/* {payment.referenceNumber && (
                                                <div>
                                                    <p className="text-xs text-gray-500 mb-1">Reference / Cheque No.</p>
                                                    <p className="text-sm text-gray-700 font-mono">{payment.referenceNumber}</p>
                                                </div>
                                            )} */}
                                            {payment.notes && (
                                                <div className="md:col-span-2">
                                                    <p className="text-xs text-gray-500 mb-1">Notes</p>
                                                    <p className="text-sm text-gray-600 bg-gray-50 p-2 rounded">{payment.notes}</p>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Footer */}
                {/* <div className="flex justify-between items-center p-6 border-t border-gray-200 bg-gray-50">
                    {summary && summary.totalPayments > 0 && (
                        <div className="text-sm text-gray-500">
                            Showing {payments.length} payment{payments.length !== 1 ? 's' : ''}
                        </div>
                    )}
                    <button
                        onClick={onClose}
                        className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-md transition-colors ml-auto"
                    >
                        Close
                    </button>
                </div> */}
            </div>
        </div>
    );
};

export default CustomerPaymentHistoryModal;