import type React from "react";
import { useState, useEffect } from "react";
import Modal from "@components/admin/Modal";
import { UploadCloud } from "lucide-react";
import SearchableDropdown from "@components/admin/SearchableDropdown";
import DateInput from "@components/admin/DateInput";
import type { OptionType } from '@models/common';

// Props for the modal component
interface PaymentModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (data: any) => void;
    totalAmount: number;
    paymentModes: IPaymentMode[]
}

interface IPaymentMode {
    id: string;
    name: string;
    slug: string;
}

// Data structure for the payment form
interface PaymentModalData {
    paymentMode: string;
    paymentModeSlug: string;
    checkNumber?: string;
    paymentDate?: Date | null;
    amount?: number;
    paid_amount?: number;
    due_amount?: number;
    notes?: string | null;
    attachment?: File | null;
}

// interface productItem {
//     id: string;
//     name: string;
//     unit: string;
//     qty: number;
//     rate: number;
//     discount: number;
//     tax: number;
//     amount: number;
//     tax_group_id?: string;
//     discount_type?: 'Fixed' | 'Percentage';
//     discount_value?: number;
// }

const PaymentModal: React.FC<PaymentModalProps> = ({ isOpen, onClose, onConfirm, totalAmount, paymentModes }) => {
    const [data, setData] = useState<PaymentModalData>({
        paymentMode: '',
        paymentModeSlug: '',
        checkNumber: '',
        paymentDate: new Date(),
        amount: totalAmount || 0,
        paid_amount: 0,
        due_amount: 0,
        notes: '',
        attachment: null,
    });

    const [paymentFormErrors, setPaymentFormErrors] = useState<{ [key: string]: string }>({});

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        if (name === 'paid_amount') {
            setData(prevData => ({
                ...prevData,
                paid_amount: Number(value),
                due_amount: (prevData.amount ?? 0) - Number(value),
            }));
        } else {
            setData(prevData => ({
                ...prevData,
                [name]: value,
            }));
        }
    };

    const handlePaymentModeChange = (selectedOption: OptionType | null) => {
        setData(prevData => ({
            ...prevData,
            paymentMode: selectedOption?.id || '',
            paymentModeSlug: selectedOption?.name || '',
        }));
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            setData(prevData => ({
                ...prevData,
                attachment: file,
            }));
        }
    };

    const validatePaymentForm = () => {
        const errors: { [key: string]: string } = {};

        if (!data.paymentDate) {
            errors.paymentDate = 'Payment Date is required.';
        }
        if (!data.paymentMode) {
            errors.paymentMode = 'Payment Mode is required.';
        }
        if (!data.amount) {
            errors.amount = 'Amount is required.';
        }
        if (!data.paid_amount) {
            errors.paid_amount = 'Paid Amount is required.';
        }
        if ((data.paid_amount ?? 0) > (data.amount ?? 0)) {
            errors.paid_amount = 'Paid Amount cannot be greater than Total Amount.';
        } else if ((data.paid_amount ?? 0) < 1) {
            errors.paid_amount = 'Paid Amount cannot be less than 1.';
        }
        if (data.attachment && data.attachment.size > 5 * 1024 * 1024) {
            errors.attachment = 'File size must be less than 5MB.';
        }
        setPaymentFormErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!validatePaymentForm()) return;
        onConfirm(data);
    };

    // Reset form when the modal is closed
    useEffect(() => {
        if (!isOpen) {
            setData({
                paymentMode: '',
                paymentModeSlug: '',
                checkNumber: '',
                paymentDate: null,
                amount: totalAmount || 0,
                paid_amount: 0,
                due_amount: 0,
                notes: '',
                attachment: null
            });
            setPaymentFormErrors({});
        }
    }, [isOpen, totalAmount]);

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Add New Payment">
            <form onSubmit={handleSubmit} className="p-1">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* Reference Number / Check Number */}
                    <div>
                        <label htmlFor="checkNumber" className="block text-sm font-medium text-gray-700 pb-1">
                            {data.paymentModeSlug === 'cheque' ? 'Check Number' : 'Reference Number'}
                        </label>
                        <input
                            type="text"
                            id="checkNumber"
                            name="checkNumber"
                            value={data.checkNumber}
                            onChange={handleChange}
                            className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                        />
                        {paymentFormErrors.checkNumber && <span className="text-red-500 text-sm">{paymentFormErrors.checkNumber}</span>}
                    </div>

                    {/* Payment Date */}
                    <div>
                        <DateInput
                            label="Payment Date"
                            value={data.paymentDate || null}
                            onChange={(newDate) => setData(prevData => ({ ...prevData, paymentDate: newDate || null }))}
                            isRequired
                        />
                        {paymentFormErrors.paymentDate && <span className="text-red-500 text-sm">{paymentFormErrors.paymentDate}</span>}
                    </div>

                    {/* Payment Mode */}
                    <div>
                        <SearchableDropdown
                            label="Payment Mode"
                            options={paymentModes}
                            value={paymentModes.find(option => option.id === data.paymentMode) || null}
                            onChange={(_, selectedOption) => handlePaymentModeChange(selectedOption)}
                            placeholder="Select Payment Mode"
                            required
                        />
                        {paymentFormErrors.paymentMode && <span className="text-red-500 text-sm">{paymentFormErrors.paymentMode}</span>}
                    </div>

                    {/* Amount */}
                    <div>
                        <label htmlFor="amount" className="block text-sm font-medium text-gray-700 pb-1">Amount <span className="text-red-500">*</span></label>
                        <input
                            type="number"
                            id="amount"
                            name="amount"
                            value={data.amount}
                            onChange={handleChange}
                            readOnly
                            className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                        />
                        {paymentFormErrors.amount && <span className="text-red-500 text-sm">{paymentFormErrors.amount}</span>}
                    </div>

                    {/* Paid Amount */}
                    <div>
                        <label htmlFor="paid_amount" className="block text-sm font-medium text-gray-700 pb-1">Paid Amount <span className="text-red-500">*</span></label>
                        <input
                            type="number"
                            id="paid_amount"
                            name="paid_amount"
                            value={data.paid_amount}
                            onChange={handleChange}
                            className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                        />
                        {paymentFormErrors.paid_amount && <span className="text-red-500 text-sm">{paymentFormErrors.paid_amount}</span>}
                    </div>

                    {/* Due Amount */}
                    <div>
                        <label htmlFor="due_amount" className="block text-sm font-medium text-gray-700 pb-1">Due Amount <span className="text-red-500">*</span></label>
                        <input
                            type="number"
                            id="due_amount"
                            name="due_amount"
                            value={data.due_amount}
                            className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                            readOnly
                        />
                        {paymentFormErrors.due_amount && <span className="text-red-500 text-sm">{paymentFormErrors.due_amount}</span>}
                    </div>

                    {/* Notes */}
                    <div className="md:col-span-3">
                        <label htmlFor="notes" className="block text-sm font-medium text-gray-700">Notes</label>
                        <textarea
                            id="notes"
                            name="notes"
                            value={data.notes || ''}
                            onChange={handleChange}
                            rows={2}
                            className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                        />
                    </div>

                    {/* Attachment */}
                    <div className="md:col-span-3">
                        <label className="block text-sm font-medium text-gray-700">Attachment</label>
                        <div className="mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-gray-300 border-dashed rounded-md">
                            <div className="space-y-1 text-center">
                                <UploadCloud className="mx-auto h-12 w-12 text-gray-400" />
                                <div className="flex text-sm text-gray-600">
                                    <label htmlFor="attachment" className="relative cursor-pointer bg-white rounded-md font-medium text-purple-600 hover:text-purple-600 focus-within:outline-none focus-within:ring-2 focus-within:ring-offset-2 focus-within:ring-purple-600">
                                        <span className="font-bold">Browse your files</span>
                                        <input id="attachment" name="attachment" type="file" className="sr-only" onChange={handleFileChange} />
                                    </label>
                                </div>
                                <p className="text-xs text-gray-500">Maximum size : 5 MB</p>
                            </div>
                        </div>
                        {data.attachment && <p className="mt-2 text-sm text-gray-500">Selected file: {data.attachment.name}</p>}
                        {paymentFormErrors.attachment && <span className="text-red-500 text-sm">{paymentFormErrors.attachment}</span>}
                    </div>
                </div>

                <div className="flex justify-between items-center px-6 pb-6 pt-4">
                    <button
                        type="button"
                        onClick={() => { onClose(); setPaymentFormErrors({}); }}
                        className="px-6 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500 cursor-pointer">
                        Cancel
                    </button>
                    <button
                        type="submit"
                        className="px-6 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-purple-600 hover:bg-gray-950 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-600 cursor-pointer">
                        Create
                    </button>
                </div>
            </form>
        </Modal>
    );
};

export default PaymentModal;