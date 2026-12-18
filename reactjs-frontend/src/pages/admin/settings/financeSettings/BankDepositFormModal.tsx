import React, { type FC, useState } from "react";
import { useSelector } from "react-redux";
import axios from "axios";
import { toast } from "react-toastify";
import Modal from "@components/admin/Modal";
import DateInput from "@components/admin/DateInput";
import SubmitButton from "@components/admin/SubmitButton";
import Constants from "@constants/api";
import type { RootState } from "@store/index";
import type { BankAccount, BankDeposit } from "@models/bank-account";
import { useCurrencyFormatter } from "@hooks/useCurrencyFormatter";

interface Props {
    isOpen: boolean;
    onClose: () => void;
    // Called after the amount was saved, so the caller can refresh balances
    onSaved: () => void;
    bankAccount: BankAccount;
    // Set to edit an existing entry instead of adding a new one
    deposit?: BankDeposit | null;
}

interface DepositFormData {
    amount: string;
    depositDate: Date | null;
    source: string;
    notes: string;
}

const toFormData = (deposit?: BankDeposit | null): DepositFormData => ({
    amount: deposit ? String(deposit.amount) : "",
    depositDate: deposit ? new Date(deposit.depositDate) : new Date(),
    source: deposit?.source ?? "",
    notes: deposit?.notes ?? "",
});

// YYYY-MM-DD in local time, so the picked day doesn't shift with the timezone
const toDateString = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

const BankDepositFormModal: FC<Props> = ({ isOpen, onClose, onSaved, bankAccount, deposit }) => {
    const { token } = useSelector((state: RootState) => state.auth);
    const { format } = useCurrencyFormatter();
    const isEditMode = Boolean(deposit);
    const [formData, setFormData] = useState<DepositFormData>(() => toFormData(deposit));
    const [formErrors, setFormErrors] = useState<{ [key: string]: string }>({});
    const [isSaving, setIsSaving] = useState(false);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const validateForm = () => {
        const newErrors: { [key: string]: string } = {};
        const amount = Number(formData.amount);
        if (!formData.amount || !(amount > 0)) {
            newErrors.amount = 'Amount must be greater than 0.';
        } else if (amount > 9999999999) {
            newErrors.amount = 'Amount cannot exceed 9,999,999,999.';
        }
        if (!formData.depositDate || isNaN(formData.depositDate.getTime())) newErrors.depositDate = 'Date is required.';
        if (!formData.source.trim()) newErrors.source = 'Source is required.';
        setFormErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!validateForm()) return;

        const payload = {
            bankAccountId: bankAccount.id,
            amount: Number(formData.amount),
            depositDate: toDateString(formData.depositDate as Date),
            source: formData.source.trim(),
            notes: formData.notes.trim(),
        };

        try {
            setIsSaving(true);
            if (deposit) {
                await axios.put(`${Constants.UPDATE_BANK_DEPOSIT_URL}/${deposit.id}`, payload, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                toast.success('Amount updated successfully');
            } else {
                await axios.post(Constants.CREATE_BANK_DEPOSIT_URL, payload, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                toast.success('Amount added successfully');
            }
            onSaved();
        } catch (error) {
            const data = axios.isAxiosError(error) ? error.response?.data : undefined;
            setFormErrors(data?.errors || {});
            toast.error(data?.message || 'Something went wrong. Please try again.');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={isEditMode ? 'Edit Added Amount' : 'Add Amount'} size="lg">
            <form onSubmit={handleSubmit} className="space-y-4">
                <div className="rounded-md border border-gray-200 bg-gray-50 px-4 py-3 text-sm">
                    <p className="font-medium text-gray-700">{bankAccount.bankName} · {bankAccount.accountNumber}</p>
                    <p className="text-gray-500 mt-1">Current balance: {format(bankAccount.currentBalance ?? 0)}</p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                    {/* Amount */}
                    <div>
                        <label className="block font-medium text-sm text-gray-700 ">Amount <span className="text-red-500">*</span></label>
                        <input name="amount" value={formData.amount} onChange={handleChange} type="number" step="any" placeholder="Enter Amount" className="mt-1 border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600" />
                        {formErrors.amount && <p className="text-red-500 text-xs mt-1">{formErrors.amount}</p>}
                    </div>

                    {/* Date */}
                    <div>
                        <DateInput
                            label="Date"
                            value={formData.depositDate}
                            onChange={(date) => setFormData(prev => ({ ...prev, depositDate: date }))}
                            isRequired
                        />
                        {formErrors.depositDate && <p className="text-red-500 text-xs mt-1">{formErrors.depositDate}</p>}
                    </div>
                </div>

                {/* Source */}
                <div>
                    <label className="block font-medium text-sm text-gray-700 ">Source <span className="text-red-500">*</span></label>
                    <input name="source" value={formData.source} onChange={handleChange} type="text" maxLength={100} placeholder="e.g. HDFC business loan, borrowed from a partner" className="mt-1 border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600" />
                    {formErrors.source && <p className="text-red-500 text-xs mt-1">{formErrors.source}</p>}
                </div>

                {/* Notes */}
                <div>
                    <label className="block font-medium text-sm text-gray-700 ">Notes</label>
                    <textarea name="notes" value={formData.notes} onChange={handleChange} rows={3} maxLength={500} placeholder="Enter Notes" className="mt-1 border border-gray-300 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600 resize-none" />
                    {formErrors.notes && <p className="text-red-500 text-xs mt-1">{formErrors.notes}</p>}
                </div>

                {isEditMode && <p className="text-gray-500 text-xs">Changing the amount corrects its bank transaction and the current balance.</p>}

                {/* Buttons */}
                <div className="flex justify-end pt-4 space-x-2">
                    <button type="button" onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-100 cursor-pointer">Cancel</button>
                    <SubmitButton isDisabled={isSaving} isLoading={isSaving} mode={isEditMode ? "edit" : "create"}>
                        {!isEditMode && !isSaving ? 'Add Amount' : undefined}
                    </SubmitButton>
                </div>
            </form>
        </Modal>
    );
};

export default BankDepositFormModal;
