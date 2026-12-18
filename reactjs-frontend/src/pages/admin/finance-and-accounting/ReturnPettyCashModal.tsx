import Modal from "@components/admin/Modal";
import SubmitButton from "@components/admin/SubmitButton";
import Constants from "@constants/api";
import type { ReturnPettyCashFormData } from "@models/petty-cash";
import type { RootState } from "@store/index";
import axios from "axios";
import { useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";

interface Props {
    isOpen: boolean;
    currentBalance: number
    onClose: () => void;
    onSuccess: () => void;
    editItem?: any
}
const ReturnPettyCashModal: React.FC<Props> = ({ isOpen, currentBalance, onClose, onSuccess }) => {
    const prepareInitialFormData = () => {
        const initialData = {
            amount: 0,
            note: ''
        }

        return initialData
    }
    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
    const [formData, setFormData] = useState<ReturnPettyCashFormData>(prepareInitialFormData());
    const [formErrors, setFormErrors] = useState<{ [key: string]: string }>({});
    const [isSaving, setIsSaving] = useState(false);

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setFormData((prev) => ({
            ...prev,
            [name]: value
        }));
    }
    const validated = () => {
        const newErrors: { [key: string]: string } = {};
        if (!formData.amount) {
            newErrors.amount = 'Amount is required.';
        } else if (formData.amount <= 0) {
            newErrors.amount = 'Amount must be greater than 0.';
        }
        if (formData.amount > currentBalance) {
            newErrors.amount = `Amount cannot exceed current balance (${systemSettings?.currency.symbol}${currentBalance}) in petty cash.`;
        }
        setFormErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    }
    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!validated()) return false;
        try {
            setIsSaving(true);
            await axios.put(Constants.RETURN_AMOUNT_TO_PETTY_CASH_URL, formData, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            toast.success('Petty Cash returned successfully.');
            onSuccess();
        } catch (error) {
            toast.error('Something went wrong');
        } finally {
            setIsSaving(false);
        }
    }
    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Return Petty Cash">
            <form onSubmit={handleSubmit}>
                <div className="mb-4">
                    <label htmlFor="amount" className="block text-sm font-medium text-red-500">Amount *</label>
                    <input type="number" name="amount" id="amount"
                        value={formData.amount}
                        onChange={handleInputChange}
                        className="border border-gray-300 mt-1 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"
                    />
                    {formErrors.amount && <p className="text-red-500 text-xs mt-1">{formErrors.amount}</p>}
                </div>
                <div className="mb-4">
                    <label htmlFor="note" className="block text-sm font-medium text-gray-700">Note</label>
                    <textarea name="note" id="note"
                        value={formData.note}
                        onChange={handleInputChange}
                        rows={3}
                        placeholder="Add a note (optional)"
                        className="border border-gray-300 mt-1 rounded-md px-4 py-2 w-full  text-gray-950  focus:outline-none focus:ring-1 focus:ring-purple-600"
                    />
                    {formErrors.note && <p className="text-red-500 text-xs mt-1">{formErrors.note}</p>}
                </div>
                {/* Submit Buuton */}
                <div className="mb-4 flex justify-end">
                    <button type="button" onClick={onClose}
                        className="bg-gray-200 hover:bg-gray-300 text-gray-800 px-4 py-2 rounded-md shadow cursor-pointer mr-2">
                        Cancel
                    </button>
                    <SubmitButton
                        isDisabled={isSaving}
                        isLoading={isSaving}
                        mode="create"
                    />
                </div>
            </form>
        </Modal>
    );
};

export default ReturnPettyCashModal;
