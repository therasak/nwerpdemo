import {useEffect, useMemo, useState, type FC} from "react";
import {X, Clock, Calendar, BanknoteArrowDown, CreditCard, Edit, Trash2Icon} from "lucide-react";
import axios from "axios";
import {useSelector} from "react-redux";
import type {RootState} from "@store/index";
import Constants from "@constants/api";
import {toast} from "react-toastify";
import LoaderSpinner from "@components/admin/LoaderSpinner";
import DeleteConfirmationModal from "@components/admin/DeleteConfirmationModal";
import useDateFormatter from "@hooks/useDateFormatter";
import {useCurrencyFormatter} from "@hooks/useCurrencyFormatter";
import PaymentModeBadge from "@components/admin/PaymentModeBadge";
import {hasPermission} from "@utils/hasPermission";
import {BiMoneyWithdraw} from "react-icons/bi";
import PaymentFormModal from "./PaymentFormModal";
import type {EditPaymentData} from "./PaymentFormModal";

interface PaymentHistory extends Omit<EditPaymentData, 'paymentMode'> {
    paymentMode: {
        _id: string;
        name: string;
        slug: string;
        status: string;
    } | null;
    createdAt: string;
}

interface PaymentHistoryModalProps {
    isOpen: boolean;
    onClose: () => void;
    // Called after a payment was edited or deleted, so the caller can refresh
    onChange?: () => void;
    purchaseId: string;
    purchaseNumber?: string;
    supplierName?: string;
}

const PaymentHistoryModal: FC<PaymentHistoryModalProps> = ({
    isOpen,
    onClose,
    onChange,
    purchaseId,
    purchaseNumber,
    supplierName,
}) => {
    const {token} = useSelector((state: RootState) => state.auth);
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);
    const permissions = systemSettings?.permissions || [];
    const canEdit = hasPermission(permissions, 'supplier-payments', 'edit');
    const canDelete = hasPermission(permissions, 'supplier-payments', 'delete');
    const [payments, setPayments] = useState<PaymentHistory[]>([]);
    const [summary, setSummary] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [paymentToEdit, setPaymentToEdit] = useState<PaymentHistory | null>(null);
    const [paymentToDelete, setPaymentToDelete] = useState<PaymentHistory | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const {formatDate} = useDateFormatter();
    const {format} = useCurrencyFormatter();

    // The GRN as the payment form needs it for an edit. Memoized: a new object
    // on every render would make the form reset what the user typed.
    const editGRN = useMemo(() => summary ? {
        id: purchaseId,
        grnNumber: purchaseNumber || '',
        totalAmount: summary.grnTotalAmount,
        paidAmount: summary.totalAmount,
        dueAmount: summary.dueAmount,
        balanceAmount: summary.dueAmount,
        billTo: summary.supplierId ? {id: summary.supplierId} : undefined,
        currency: summary.currency ?? undefined
    } : null, [summary, purchaseId, purchaseNumber]);

    useEffect(() => {
        if (isOpen && purchaseId) {
            fetchPaymentHistory();
        }
    }, [isOpen, purchaseId]);

    const fetchPaymentHistory = async () => {
        try {
            setIsLoading(true);
            const response = await axios.get(
                `${Constants.GET_PAYMENT_HISTORY_BY_PURCHASE_URL}/${purchaseId}`,
                {
                    headers: {Authorization: `Bearer ${token}`}
                }
            );

            setPayments(response.data.data?.payments || []);
            setSummary(response.data.data?.summary || null);
        } catch (error) {
            console.error("Error fetching payment history:", error);
        } finally {
            setIsLoading(false);
        }
    };

    const handlePaymentChanged = () => {
        fetchPaymentHistory();
        onChange?.();
    };

    const confirmDelete = async () => {
        if (!paymentToDelete) return;
        try {
            setIsDeleting(true);
            await axios.delete(`${Constants.DELETE_SUPPLIER_PAYMENT_URL}/${paymentToDelete._id}`, {
                headers: {Authorization: `Bearer ${token}`}
            });
            toast.success('Payment deleted successfully');
            setPaymentToDelete(null);
            handlePaymentChanged();
        } catch (error: any) {
            console.error("Error deleting payment:", error);
            // e.g. the bank account it was paid from no longer exists
            const data = error.response?.data;
            toast.error((data?.errors && Object.values(data.errors)[0]) || data?.message || 'Failed to delete payment');
        } finally {
            setIsDeleting(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
            {/* Overlay */}
            <div
                className="absolute inset-0 bg-black/40 backdrop-blur-sm"
                onClick={onClose}
            />

            {/* Modal */}
            <div className="relative bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[90vh] overflow-hidden z-10">
                {/* Header */}
                <div className="flex justify-between items-center p-6 border-b border-gray-200 bg-linear-to-r from-purple-50 to-white">
                    <div>
                        <h2 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
                            <CreditCard size={20} className="text-purple-600" />
                            Payment History
                        </h2>
                        {purchaseNumber && (
                            <p className="text-sm text-gray-500 mt-1">
                                GRN #{purchaseNumber}
                            </p>
                        )}
                        {supplierName && (
                            <p className="text-sm text-gray-500">
                                Supplier: {supplierName}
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
                {summary && (
                    <div className="p-6 bg-gray-50 border-b border-gray-200">
                        <div className="grid grid-cols-3 gap-4">
                            <div className="bg-white rounded-lg p-4 shadow-sm">
                                <div className="flex items-center gap-2 text-gray-600 mb-2">
                                    <BiMoneyWithdraw size={18} />
                                    <span className="text-sm font-medium">Total Paid</span>
                                </div>
                                <p className="text-2xl font-bold text-gray-900">
                                    {summary?.currency?.symbol}{format(summary.totalAmount || 0)}
                                </p>
                            </div>

                            <div className="bg-white rounded-lg p-4 shadow-sm">
                                <div className="flex items-center gap-2 text-gray-600 mb-2">
                                    <BanknoteArrowDown size={18} />
                                    <span className="text-sm font-medium">Total Purchase Value</span>
                                </div>
                                <p className="text-2xl font-bold text-gray-900">
                                    {systemSettings?.currency?.symbol}{format(summary.totalPurchaseValue || 0)}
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
                                    <Calendar size={18} />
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
                <div className="overflow-y-auto max-h-[calc(90vh-280px)] p-6">
                    {isLoading ? (
                        <div className="flex justify-center py-8">
                            <LoaderSpinner />
                        </div>
                    ) : payments.length === 0 ? (
                        <div className="text-center py-8 text-gray-500">
                            No payment records found for this GRN
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {payments.map((payment) => (
                                <div
                                    key={payment._id}
                                    className="border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow"
                                >
                                    <div className="flex justify-between items-center mb-3">
                                        <div>
                                            <p className="font-semibold text-gray-900">
                                                Payment #{payment.paymentId}
                                            </p>
                                            <div className="flex items-center gap-2 mt-1">
                                                <Calendar size={14} className="text-gray-400" />
                                                <span className="text-sm text-gray-600">
                                                    {formatDate(payment.paymentDate, systemSettings?.dateFormat.format || 'd-m-Y')}
                                                </span>
                                            </div>
                                        </div>
                                        {/* <PaymentModeBadge mode={payment.paymentMode?.name || payment.sourceType} /> */}
                                        <PaymentModeBadge
                                            mode={
                                                payment.sourceType === 'PETTY_CASH'
                                                    ? 'petty cash'
                                                    : payment.sourceType === 'VOUCHER'
                                                        ? 'voucher'
                                                        : payment.paymentMode?.name || ''
                                            }
                                        />
                                        <p className="text-lg font-bold text-green-600">
                                            {summary?.currency?.symbol}{format(payment.paidAmount)}
                                        </p>
                                        {(canEdit || canDelete) && (
                                            <div className="flex items-center gap-1">
                                                {canEdit && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setPaymentToEdit(payment)}
                                                        className="p-2 rounded-md text-gray-500 hover:text-purple-600 hover:bg-purple-50 cursor-pointer"
                                                        title="Edit payment"
                                                        aria-label="Edit payment"
                                                    >
                                                        <Edit size={16} />
                                                    </button>
                                                )}
                                                {canDelete && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setPaymentToDelete(payment)}
                                                        className="p-2 rounded-md text-gray-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                                        title="Delete payment"
                                                        aria-label="Delete payment"
                                                    >
                                                        <Trash2Icon size={16} />
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    {(payment.referenceNumber || payment.notes) && (
                                        <div className="grid grid-cols-2 gap-3 mt-3 pt-3 border-t border-gray-100">
                                            {/* <div>
                                                <p className="text-xs text-gray-500 mb-1">Payment Mode</p>
                                                <p className="text-sm text-gray-700 capitalize">
                                                    {payment.sourceType || payment.paymentMode?.name || 'N/A'}
                                                </p>
                                            </div> */}
                                            {payment.referenceNumber && (
                                                <div>
                                                    <p className="text-xs text-gray-500 mb-1">Reference Number</p>
                                                    <p className="text-sm text-gray-700">{payment.referenceNumber}</p>
                                                </div>
                                            )}
                                            {payment.notes && (
                                                <div className="col-span-2">
                                                    <p className="text-xs text-gray-500 mb-1">Notes</p>
                                                    <p className="text-sm text-gray-700">{payment.notes}</p>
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
                {/* <div className="flex justify-end p-6 border-t border-gray-200 bg-gray-50">
                    <button
                        onClick={onClose}
                        className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-md transition-colors"
                    >
                        Close
                    </button>
                </div> */}
            </div>

            {paymentToEdit && editGRN && (
                <PaymentFormModal
                    isOpen
                    onClose={() => setPaymentToEdit(null)}
                    onConfirm={() => {
                        setPaymentToEdit(null);
                        handlePaymentChanged();
                    }}
                    editPayment={paymentToEdit}
                    initialGRN={editGRN}
                />
            )}

            <DeleteConfirmationModal
                isOpen={!!paymentToDelete}
                onClose={() => setPaymentToDelete(null)}
                onConfirm={confirmDelete}
                title="Delete Payment"
                message={paymentToDelete && (
                    <>
                        Delete payment #{paymentToDelete.paymentId} of {summary?.currency?.symbol}{format(paymentToDelete.paidAmount)}?{' '}
                        {paymentToDelete.sourceType === 'VOUCHER'
                            ? 'The amount goes back to the supplier\'s voucher balance.'
                            : `The amount is refunded to the ${paymentToDelete.sourceType === 'BANK' ? 'bank account' : 'petty cash'} it was paid from.`}
                    </>
                )}
                isDeleting={isDeleting}
            />
        </div>
    );
};

export default PaymentHistoryModal;