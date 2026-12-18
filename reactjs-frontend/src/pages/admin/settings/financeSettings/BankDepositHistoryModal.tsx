import { type FC, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import axios from "axios";
import { toast } from "react-toastify";
import { CirclePlusIcon, Edit, Trash2Icon } from "lucide-react";
import Modal from "@components/admin/Modal";
import Table from "@components/admin/Table";
import TableRow from "@components/admin/TableRow";
import LoaderSpinner from "@components/admin/LoaderSpinner";
import DeleteConfirmationModal from "@components/admin/DeleteConfirmationModal";
import Constants from "@constants/api";
import type { RootState } from "@store/index";
import type { BankAccount, BankDeposit, BankDepositSummary } from "@models/bank-account";
import { hasPermission } from "@utils/hasPermission";
import { useCurrencyFormatter } from "@hooks/useCurrencyFormatter";
import useDateFormatter from "@hooks/useDateFormatter";
import BankDepositFormModal from "./BankDepositFormModal";

interface Props {
    isOpen: boolean;
    onClose: () => void;
    // Called after an amount was added, edited or deleted, so the caller can refresh balances
    onChange: () => void;
    bankAccount: BankAccount;
}

const BankDepositHistoryModal: FC<Props> = ({ isOpen, onClose, onChange, bankAccount }) => {
    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
    const permissions = systemSettings?.permissions || [];
    const canCreate = hasPermission(permissions, 'finance-settings', 'create');
    const canEdit = hasPermission(permissions, 'finance-settings', 'edit');
    const canDelete = hasPermission(permissions, 'finance-settings', 'delete');
    const dateFormat = systemSettings?.dateFormat.format || "DD-MM-YYYY";
    const { format } = useCurrencyFormatter();
    const { formatDate } = useDateFormatter();
    const [deposits, setDeposits] = useState<BankDeposit[]>([]);
    const [summary, setSummary] = useState<BankDepositSummary>({ totalAmount: 0, totalDeposits: 0 });
    const [isLoading, setIsLoading] = useState(false);
    const [showForm, setShowForm] = useState(false);
    const [depositToEdit, setDepositToEdit] = useState<BankDeposit | null>(null);
    const [depositToDelete, setDepositToDelete] = useState<BankDeposit | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    const fetchDeposits = async () => {
        try {
            setIsLoading(true);
            const response = await axios.get(Constants.GET_BANK_DEPOSITS_URL, {
                params: { bankAccountId: bankAccount.id },
                headers: { 'Authorization': `Bearer ${token}` }
            });
            setDeposits(response.data.data?.deposits || []);
            setSummary(response.data.data?.summary || { totalAmount: 0, totalDeposits: 0 });
        } catch (error) {
            console.error("Error fetching added amounts:", error);
            toast.error("Failed to fetch added amounts.");
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        if (isOpen) fetchDeposits();
    }, [isOpen, bankAccount.id]);

    const handleDepositsChanged = () => {
        fetchDeposits();
        onChange();
    };

    const openForm = (deposit: BankDeposit | null) => {
        setDepositToEdit(deposit);
        setShowForm(true);
    };

    const confirmDelete = async () => {
        if (!depositToDelete) return;
        try {
            setIsDeleting(true);
            await axios.delete(`${Constants.DELETE_BANK_DEPOSIT_URL}/${depositToDelete.id}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            toast.success('Amount deleted successfully');
            setDepositToDelete(null);
            handleDepositsChanged();
        } catch (error) {
            console.error("Error deleting added amount:", error);
            // e.g. the money was already spent, so the balance can't cover taking it back out
            const data = axios.isAxiosError(error) ? error.response?.data : undefined;
            toast.error((data?.errors && Object.values(data.errors)[0]) || data?.message || 'Failed to delete amount');
        } finally {
            setIsDeleting(false);
        }
    };

    const actions = [
        ...(canEdit ? [{ label: 'Edit', icon: <Edit size={14} />, onClick: (item: BankDeposit) => openForm(item) }] : []),
        ...(canDelete ? [{ label: 'Delete', icon: <Trash2Icon size={14} />, onClick: (item: BankDeposit) => setDepositToDelete(item) }] : []),
    ];
    const tableHeaders = ["#", "Date", "Source", "Notes", "Amount", "Added By"];
    if (actions.length > 0) tableHeaders.push("Actions");

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Added Amounts" size="4xl">
            <div className="space-y-4">
                <div className="flex justify-between items-start gap-4">
                    <div>
                        <p className="font-semibold text-gray-700">{bankAccount.bankName}</p>
                        <p className="text-sm text-gray-500">{bankAccount.accountHoldername} · {bankAccount.accountNumber}</p>
                    </div>
                    {canCreate && (
                        <button
                            type="button"
                            onClick={() => openForm(null)}
                            className="bg-[#2baf5a] hover:bg-green-800 text-white px-2 py-1 rounded-md shadow cursor-pointer flex items-center gap-2 shrink-0">
                            <CirclePlusIcon size={14} /> Add Amount
                        </button>
                    )}
                </div>

                {/* Summary */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                        <p className="text-sm font-medium text-gray-500">Total Added</p>
                        <p className="text-xl font-bold text-gray-800 mt-1">{format(summary.totalAmount)}</p>
                    </div>
                    <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                        <p className="text-sm font-medium text-gray-500">Entries</p>
                        <p className="text-xl font-bold text-gray-800 mt-1">{summary.totalDeposits}</p>
                    </div>
                    <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                        <p className="text-sm font-medium text-gray-500">Current Balance</p>
                        <p className="text-xl font-bold text-gray-800 mt-1">{format(bankAccount.currentBalance ?? 0)}</p>
                    </div>
                </div>

                <Table headers={tableHeaders}>
                    {!isLoading && deposits.map((deposit, index) => (
                        <TableRow
                            key={deposit.id}
                            index={index + 1}
                            row={deposit}
                            columns={[
                                formatDate(deposit.depositDate, dateFormat),
                                <span className="text-gray-700">{deposit.source}</span>,
                                <span className="block max-w-xs truncate" title={deposit.notes ?? ''}>{deposit.notes || '—'}</span>,
                                <span className="text-green-600 font-semibold">{format(deposit.amount)}</span>,
                                deposit.createdBy || '—',
                            ]}
                            actions={actions.length > 0 ? actions : undefined}
                        />
                    ))}

                    {!isLoading && deposits.length === 0 && (
                        <tr>
                            <td colSpan={tableHeaders.length} className="text-center py-4 text-gray-500 font-medium">No amounts added to this account yet</td>
                        </tr>
                    )}

                    {isLoading && (
                        <tr>
                            <td colSpan={tableHeaders.length} className="text-center py-2">
                                <LoaderSpinner />
                            </td>
                        </tr>
                    )}
                </Table>
            </div>

            {showForm && (
                <BankDepositFormModal
                    isOpen
                    onClose={() => setShowForm(false)}
                    onSaved={() => {
                        setShowForm(false);
                        handleDepositsChanged();
                    }}
                    bankAccount={bankAccount}
                    deposit={depositToEdit}
                />
            )}

            <DeleteConfirmationModal
                isOpen={!!depositToDelete}
                onClose={() => setDepositToDelete(null)}
                onConfirm={confirmDelete}
                isDeleting={isDeleting}
                title="Delete Added Amount"
                message={depositToDelete && (
                    <>Delete the {format(depositToDelete.amount)} added from {depositToDelete.source}? The amount is taken back out of this bank account.</>
                )}
            />
        </Modal>
    );
};

export default BankDepositHistoryModal;
