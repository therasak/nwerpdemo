import {useState, useEffect} from 'react';
import {useNavigate,useParams} from 'react-router-dom';
import axios from 'axios';
import Constants from '../../../constants/api';
import {toast} from 'react-toastify';
import {useSelector} from 'react-redux';
import type {RootState} from '../../../store';
import SubmitButton from '@components/admin/SubmitButton';
import SpareTableRow from './SpareTableRow';
import AsyncSelect from "react-select/async";

export interface SpareItem {
    id: string;
    name: string;
    code: string;
    unit: string;
    qty: number;
    price: number;
    description?: string;
}

interface FormErrors {
    department?: string;
    user?: string;
    reason?: string;
    request_date?: string;
    items?: string;
}

interface UserOptions {
    updatedById: string;
    firstName: string;
    lastName: string;
}

interface SpareRequestFormProps {
    requestId?: string;
}

export default function SpareRequestForm({requestId: requestIdProp}: SpareRequestFormProps) {
    const navigate = useNavigate();
    const {id: requestIdParam} = useParams<{id: string}>();
    const requestId = requestIdProp ?? requestIdParam;
    const {token} = useSelector((state: RootState) => state.auth);
    const isEditMode = Boolean(requestId);
    const [loadingRequest, setLoadingRequest] = useState(false);

    const [requestDate, setRequestDate] = useState<string>(
        new Date().toISOString().split('T')[0]
    );
    const [department, setDepartment] = useState('');
    const [reason, setReason] = useState('');
    const [items, setItems] = useState<SpareItem[]>([]);
    const [formErrors, setFormErrors] = useState<FormErrors>({});
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [selectedUser, setSelectedUser] = useState<UserOptions | null>(null);

    // Fetch existing spare request when editing
    useEffect(() => {
        const fetchRequest = async () => {
            if (!requestId)  return;

            try {
                setLoadingRequest(true);

                const response = await axios.get(
                    `${Constants.SPARE_REQUEST_CONTROLLER}/${requestId}`,
                    {headers: {Authorization: `Bearer ${token}`}}
                );

                const data = response.data.data;

                setRequestDate(data.request_date?.split('T')[0] || '');
                setDepartment(data.department || '');
                setReason(data.reason || '');

                const mappedItems: SpareItem[] = (data.spares || []).map((s: any) => ({
                    id: s.spare?._id || '',
                    name: s.spare?.spareName || '',
                    code: s.spare?.spareCode || '',
                    unit: s.spare?.unit?.unit_name || '',
                    qty: s.quantity || 1,
                    price: s.spare?.price || 0,
                    description: s.spare?.description || '',
                }));
                setItems(mappedItems);

                if (data.requestedById) {
                    setSelectedUser({
                        updatedById: data.requestedById._id,
                        firstName: data.requestedById.firstName || '',
                        lastName: data.requestedById.lastName || '',
                    });
                }
            } catch (error) {
                console.error('Failed to fetch spare request:', error);
                toast.error('Failed to load spare request');
            } finally {
                setLoadingRequest(false);
            }
        };

        fetchRequest();
    }, [requestId, token]);

    const handleNewRow = () => {
        const newId = crypto.randomUUID();
        setItems(prev => [
            ...prev,
            {id: newId, name: '', code: '', unit: '', qty: 1, price: 0, description: ''}
        ]);
    };

    const handleItemChange = (updatedItem: SpareItem, rowId: string) => {
        setItems(prev =>
            prev.map(item => (item.id === rowId ? updatedItem : item))
        );
    };

    const handleRemoveItem = (itemToRemove: SpareItem) => {
        setItems(prev => prev.filter(item => item.id !== itemToRemove.id));
    };

    const validate = (): boolean => {
        const errors: FormErrors = {};
        if (!department.trim()) errors.department = 'Department is required';
        if (!selectedUser) errors.user = 'Select User is required';
        if (!reason.trim()) errors.reason = 'Reason is required';
        if (!requestDate) errors.request_date = 'Request date is required';
        if (items.filter(i => i.code && i.qty > 0).length === 0) {
            errors.items = 'Add at least one spare';
        }
        setFormErrors(errors);
        return Object.keys(errors).length === 0;
    };

    // Load user options for AsyncSelect
    const loadUserOptions = async (inputValue: string): Promise<UserOptions[]> => {
        if (!inputValue) return [];

        try {
            const response = await axios.get(`${Constants.GET_RECENT_USERS_WITH_SEARCH_URL}`, {
                params: {search: inputValue, limit: 100, page: 1},
                headers: {'Authorization': `Bearer ${token}`}
            });

            return response.data.data.map((user: any) => ({
                updatedById: user.userId,
                firstName: user.firstName,
                lastName: user.lastName
            }));
        } catch (error) {
            console.error("Error fetching Users:", error);
            return [];
        }
    };

    const handleUserChange = (selectedOption: UserOptions | null) => {
        setSelectedUser(selectedOption);
    };

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!validate()) return;

        try {
            setIsSubmitting(true);

            const config = {
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            };

            const payload = {
                request_date: requestDate,
                department,
                reason,
                spares: items
                    .filter(item => item.code && item.qty > 0)
                    .map(item => ({
                        spare_id: item.id,
                        quantity: item.qty
                    })),
                requestedById: selectedUser?.updatedById
            };

            if (isEditMode) {
                await axios.put(`${Constants.SPARE_REQUEST_CONTROLLER}/${requestId}`, payload, config);
                toast.success('Spare request updated successfully!');
            } else {
                await axios.post(Constants.SPARE_REQUEST_CONTROLLER, payload, config);
                toast.success('Spare request created successfully!');
            }

            navigate('/admin/spare-request');
        } catch (error: any) {
            toast.error('Something went wrong');
        } finally {
            setIsSubmitting(false);
        }
    };

    if (loadingRequest) {
        return <div className="p-6 text-center text-gray-500">Loading spare request...</div>;
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-4 bg-white">
            <div className="flex flex-row justify-between flex-wrap gap-4">
                <div className="flex flex-row gap-3 justify-center items-center">
                    <label className="w-max text-xl font-medium whitespace-nowrap">
                        Request Date:
                    </label>
                    <input
                        type="date"
                        name="request_date"
                        value={requestDate}
                        onChange={e => setRequestDate(e.target.value)}
                        className="mt-1 block text-black bg-gray-200 p-2 w-full border border-gray-200
                            rounded-md focus:outline-none focus:ring-1 focus:ring-purple-600
                            focus:border-purple-600"
                    />
                    {formErrors.request_date && (
                        <p className="text-red-500 text-xs mt-1">{formErrors.request_date}</p>
                    )}
                </div>

                <div className="flex flex-row gap-3 justify-center items-center">
                    <label className="w-max text-xl font-medium whitespace-nowrap">
                        Department:
                    </label>
                    <input
                        type="text"
                        name="department"
                        value={department}
                        onChange={e => setDepartment(e.target.value)}
                        placeholder="Enter department..."
                        className="mt-1 block text-black bg-gray-200 p-2 w-full border border-gray-200
                            rounded-md focus:outline-none focus:ring-1 focus:ring-purple-600
                            focus:border-purple-600"
                    />
                    {formErrors.department && (
                        <p className="text-red-500 text-xs mt-1">{formErrors.department}</p>
                    )}
                </div>
            </div>

            <div className="flex flex-col w-full">
                <label htmlFor="reason" className="text-sm font-medium text-gray-700 mb-2">
                    Reason for Request
                </label>
                <textarea
                    name="reason"
                    id="reason"
                    value={reason}
                    onChange={e => setReason(e.target.value)}
                    placeholder="Enter reason..."
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm
                        transition-all duration-200 focus:outline-none focus:ring-2
                        focus:ring-purple-500 focus:border-purple-500 hover:border-gray-400 resize-none"
                />
                {formErrors.reason && (
                    <p className="text-red-500 text-xs mt-1">{formErrors.reason}</p>
                )}
            </div>

            <div className="bg-white rounded-lg border border-gray-200">
                <div className="p-4">
                    {formErrors.items && (
                        <span className="text-red-500 text-sm block mb-2">{formErrors.items}</span>
                    )}
                    <table className="w-full border-separate border-spacing-0 overflow-x-auto">
                        <thead className="bg-gray-950 text-white">
                            <tr>
                                <th className="p-3 text-left text-sm font-semibold rounded-tl-md">Product</th>
                                <th className="p-3 text-left text-sm font-semibold">Code</th>
                                <th className="p-3 text-left text-sm font-semibold">Description</th>
                                <th className="p-3 text-left text-sm font-semibold">Unit</th>
                                <th className="p-3 text-left text-sm font-semibold">Quantity</th>
                                <th className="p-3 text-left text-sm font-semibold rounded-tr-md">Action</th>
                            </tr>
                        </thead>

                        <tbody>
                            {items.length === 0 ? (
                                <tr className="bg-white text-gray-950">
                                    <td className="p-3 font-medium text-center" colSpan={6}>
                                        No spares added
                                    </td>
                                </tr>
                            ) : (
                                items.map(item => (
                                    <SpareTableRow
                                        key={item.id}
                                        item={item}
                                        availableItems={items}
                                        onInLineItemChange={updatedItem =>
                                            handleItemChange(updatedItem, item.id)
                                        }
                                        onDeleteItem={handleRemoveItem}
                                    />
                                ))
                            )}
                        </tbody>
                    </table>

                    <div className="p-4 flex">
                        <button
                            type="button"
                            onClick={handleNewRow}
                            className="flex items-center text-sm text-purple-600 font-semibold"
                        >
                            Add New Product
                        </button>
                    </div>
                </div>
            </div>

            <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                    User
                </label>
                <AsyncSelect
                    cacheOptions
                    loadOptions={loadUserOptions}
                    defaultOptions
                    value={selectedUser}
                    onChange={handleUserChange}
                    placeholder="Search and select user..."
                    isClearable
                    noOptionsMessage={({inputValue}) =>
                        inputValue ? "No users found" : "Type to search users"
                    }
                    getOptionLabel={(option) => `${option.firstName} ${option.lastName}`}
                    getOptionValue={(option) => option.updatedById}
                    className="react-select-container w-sm"
                    classNamePrefix="react-select"
                    styles={{
                        control: (base) => ({
                            ...base,
                            borderColor: '#d1d5db',
                            boxShadow: "none",
                            '&.react-select__control--is-focused': {
                                borderColor: '#7539ff',
                                borderWidth: "3px",
                            },
                            borderRadius: "8px",
                            minHeight: "41px",
                        })
                    }}
                />
                {formErrors.user && (
                    <span className="text-red-500 text-sm block mb-2">{formErrors.user}</span>
                )}
            </div>

            <div className="flex justify-end space-x-4 pt-6">
                <button
                    type="button"
                    onClick={() => navigate('/admin/spare-request')}
                    className="px-6 py-2 border rounded-md text-gray-700 hover:bg-gray-50"
                >
                    Cancel
                </button>

                <SubmitButton isDisabled={isSubmitting} isLoading={isSubmitting} mode={isEditMode ? 'edit' : 'create'} />
            </div>
        </form>
    );
}