import SmartDropdown from '@components/admin/SmartDropdown';
import Constants from '@constants/api';
import { ASSET_CATEGORIES } from '@constants/assetCategories';
import { useDebounce } from '@hooks/useDebounce';
import type { AssetFormData } from '@models/assets';
import type { OptionType } from '@models/common';
import type { RootState } from '@store/index';
import axios, { AxiosError } from 'axios';
import { Save } from 'lucide-react';
import React, { useState, useEffect } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';

const initialFormData: AssetFormData = {
    // serialNo: '',
    category: '',
    name: '',
    date: new Date().toISOString().split('T')[0],
    description: '',
    quantity: 1,
    uom: '',
    unitPrice: 0,
    supplierName: '',
    gst: 18
};

export default function AssetForm() {

    const { token } = useSelector((state: RootState) => state.auth);

    const [formData, setFormData] = useState<AssetFormData>(initialFormData);
    const [formErrors, setFormErrors] = useState<{ [key: string]: string }>({});
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isEditMode, setIsEditMode] = useState(false);
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();
    const { id } = useParams<{ id: string }>();

    const [unitSearchInput, setUnitSearchInput] = useState<string>('');
    const debouncedUnitSearch = useDebounce(unitSearchInput, 500);
    const [units, setUnits] = useState<OptionType[]>([]);

    useEffect(() => {
        if (id) {
            setIsEditMode(true);
            fetchAssetData(id);
        }
    }, [id]);

    useEffect(() => {
        const fetchUnitsByQuery = async () => {
            const headers = { 'Authorization': `Bearer ${token}` };
            try {
                const response = await axios.get(`${Constants.FETCH_PRODUCT_UNITS_URL}?search=${debouncedUnitSearch}`, { headers });
                const formattedUnits = response.data.data.map((unit: any) => ({
                    id: unit.id,
                    name: unit.unitName
                }));
                setUnits(formattedUnits);
            } catch (error) {
                console.error("Failed to fetch units:", error);
                toast.error("Failed to load required data for the form.");
            }
        }
        fetchUnitsByQuery();
    }, [debouncedUnitSearch, token]);

    const fetchAssetData = async (assetId: string) => {
        try {
            setLoading(true);

            const response = await axios.get(
                `${Constants.GET_ASSET_BY_ID_URL}/${assetId}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            const asset = response.data;

            setFormData({
                // serialNo: asset.serialNo,
                category: asset.category,
                name: asset.name,
                date: asset.date ? asset.date.split("T")[0] : "",
                description: asset.description,
                quantity: asset.quantity,
                uom: asset.uom,
                unitPrice: asset.unitPrice,
                supplierName: asset.supplierName,
                gst: asset.gst,
            });
        } catch (error) {
            console.error("Error fetching asset:", error);
            toast.error("Failed to load asset data");
            navigate("/admin/assets");
        } finally {
            setLoading(false);
        }
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        let parsedValue: any = value;

        // Parse numeric values
        if (name === 'quantity' || name === 'unitPrice' || name === 'gst') {
            parsedValue = parseFloat(value) || 0;
        }

        setFormData(prev => ({
            ...prev,
            [name]: parsedValue
        }));

        // Clear error for this field
        if (formErrors[name]) {
            setFormErrors(prev => ({ ...prev, [name]: '' }));
        }
    };

    const validateForm = (): boolean => {
        const errors: { [key: string]: string } = {};

        // if (!formData.serialNo.trim()) errors.serialNo = 'Serial number is required';
        if (!formData.category) errors.category = 'Category is required';
        if (!formData.name.trim()) errors.name = 'Name is required';
        if (!formData.date) errors.date = 'Date is required';
        if (formData.quantity <= 0) errors.quantity = 'Quantity must be greater than 0';
        if (formData.unitPrice <= 0) errors.unitPrice = 'Unit price must be greater than 0';
        // if (!formData.supplierName.trim()) errors.supplierName = 'Supplier name is required';
        if (!formData.uom) errors.uom = 'Unit of measurement is required';

        setFormErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();

        if (!validateForm()) return;

        try {
            setIsSubmitting(true);

            // Calculate Purchase Value and Total
            const purchaseValue = formData.quantity * formData.unitPrice;
            const gstAmount = purchaseValue * (formData.gst / 100);
            const total = purchaseValue + gstAmount;

            const payload = {
                ...formData,
                purchaseValue,
                gstAmount,
                total,
            };

            if (isEditMode && id) {
                await axios.put(
                    `${Constants.UPDATE_ASSET_URL}/${id}`,
                    payload,
                    {
                        headers: {
                            Authorization: `Bearer ${token}`,
                        },
                    }
                );

                toast.success("Asset updated successfully");
            } else {
                await axios.post(
                    Constants.CREATE_ASSET_URL,
                    payload,
                    {
                        headers: {
                            Authorization: `Bearer ${token}`,
                        },
                    }
                );

                toast.success("Asset created successfully");
            }

            navigate("/admin/assets");
        } catch (error) {
            console.error("Error saving asset:", error);

            const errorResponse = error as AxiosError<{
                errors: { [key: string]: string };
            }>;

            if (errorResponse.response?.data?.errors) {
                setFormErrors(errorResponse.response.data.errors);
            } else {
                toast.error(
                    `Failed to ${isEditMode ? "update" : "create"} asset`
                );
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleCancel = () => {
        navigate('/admin/assets');
    };

    const handleUnitSelect = (selected: any) => {
        if (selected) {
            setFormData(prev => ({
                ...prev,
                uom: String(selected.id) 
            }));
        } else {
            setFormData(prev => ({
                ...prev,
                uom: ''
            }));
        }
        // Clear error for uom if it exists
        if (formErrors.uom) {
            setFormErrors(prev => ({ ...prev, uom: '' }));
        }
    };

    if (loading) {
        return (
            <div className="flex justify-center items-center h-64">
                <div className="text-xl text-gray-600">Loading...</div>
            </div>
        );
    }

    return (
        <div className="md:p-4 bg-white-50 min-h-screen border border-gray-200 rounded">
            <h1 className="text-2xl font-bold text-gray-800 mb-6">
                {isEditMode ? 'Edit Asset' : 'Add New Asset'}
            </h1>

            <form onSubmit={handleSubmit} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-5">
                    {/* Category */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">
                            Category <span className="text-red-500">*</span>
                        </label>
                        <select
                            name="category"
                            value={formData.category}
                            onChange={handleChange}
                            className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${formErrors.category ? 'border-red-500' : 'border-gray-300'
                                }`}
                        >
                            <option value="" disabled>Select a category</option>
                            {ASSET_CATEGORIES.map((cat) => (
                                <option key={cat.value} value={cat.value}>{cat.label}</option>
                            ))}
                        </select>
                        {formErrors.category && (
                            <p className="mt-1 text-xs text-red-500">{formErrors.category}</p>
                        )}
                    </div>

                    {/* Name */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">
                            Name <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="text"
                            name="name"
                            value={formData.name}
                            onChange={handleChange}
                            className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${formErrors.name ? 'border-red-500' : 'border-gray-300'
                                }`}
                            placeholder="Enter asset name"
                        />
                        {formErrors.name && (
                            <p className="mt-1 text-xs text-red-500">{formErrors.name}</p>
                        )}
                    </div>

                    {/* Date */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">
                            Date <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="date"
                            name="date"
                            value={formData.date}
                            onChange={handleChange}
                            className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${formErrors.date ? 'border-red-500' : 'border-gray-300'
                                }`}
                        />
                        {formErrors.date && (
                            <p className="mt-1 text-xs text-red-500">{formErrors.date}</p>
                        )}
                    </div>

                    {/* Quantity */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">
                            Quantity <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="number"
                            name="quantity"
                            value={formData.quantity}
                            onChange={handleChange}
                            min="1"
                            onWheel={(e) => (e.target as HTMLInputElement).blur()}
                            className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${formErrors.quantity ? 'border-red-500' : 'border-gray-300'
                                }`}
                            placeholder="Enter quantity"
                        />
                        {formErrors.quantity && (
                            <p className="mt-1 text-xs text-red-500">{formErrors.quantity}</p>
                        )}
                    </div>

                    {/* UOM - Using SmartDropdown */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">
                            UOM <span className="text-red-500">*</span>
                        </label>
                        <SmartDropdown
                            items={units}
                            value={unitSearchInput}
                            onChange={(value) => setUnitSearchInput(value)}
                            onSelect={handleUnitSelect}
                            placeholder="Type to search unit..."
                            selectedItem={units.find(unit => unit.id === formData.uom) || null}
                        />
                        {formErrors.uom && (
                            <p className="mt-1 text-xs text-red-500">{formErrors.uom}</p>
                        )}
                    </div>

                    {/* Unit Price */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">
                            Unit Price <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="number"
                            name="unitPrice"
                            value={formData.unitPrice}
                            onChange={handleChange}
                            min="0"
                            onWheel={(e) => (e.target as HTMLInputElement).blur()}
                            className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${formErrors.unitPrice ? 'border-red-500' : 'border-gray-300'
                                }`}
                            placeholder="Enter unit price"
                        />
                        {formErrors.unitPrice && (
                            <p className="mt-1 text-xs text-red-500">{formErrors.unitPrice}</p>
                        )}
                    </div>

                    {/* GST */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">
                            GST (%)
                        </label>
                        <input
                            type="number"
                            name="gst"
                            value={formData.gst}
                            onChange={handleChange}
                            min="0"
                            max="100"
                            onWheel={(e) => (e.target as HTMLInputElement).blur()}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            placeholder="Enter GST percentage"
                        />
                    </div>

                    {/* Supplier Name */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">
                            Supplier Name
                        </label>
                        <input
                            type="text"
                            name="supplierName"
                            value={formData.supplierName}
                            onChange={handleChange}
                            className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${formErrors.supplierName ? 'border-red-500' : 'border-gray-300'
                                }`}
                            placeholder="Enter supplier name"
                        />
                        {formErrors.supplierName && (
                            <p className="mt-1 text-xs text-red-500">{formErrors.supplierName}</p>
                        )}
                    </div>

                    {/* Description */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">
                            Description
                        </label>
                        <textarea
                            name="description"
                            value={formData.description}
                            onChange={handleChange}
                            rows={1}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            placeholder="Enter asset description"
                        />
                    </div>

                    {/* Calculated Values */}
                    <div className="md:col-span-2 grid grid-cols-3 gap-4 bg-gray-50 border border-gray-200 rounded-lg p-4">
                        <div>
                            <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">
                                Purchase Value
                            </p>
                            <p className="mt-1 text-lg font-semibold text-gray-900">
                                ₹{(formData.quantity * formData.unitPrice).toFixed(2)}
                            </p>
                        </div>
                        <div>
                            <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">
                                GST Amount
                            </p>
                            <p className="mt-1 text-lg font-semibold text-green-600">
                                ₹{(formData.quantity * formData.unitPrice * (formData.gst / 100)).toFixed(2)}
                            </p>
                        </div>
                        <div>
                            <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">
                                Total (with GST)
                            </p>
                            <p className="mt-1 text-lg font-semibold text-blue-600">
                                ₹{(formData.quantity * formData.unitPrice * (1 + formData.gst / 100)).toFixed(2)}
                            </p>
                        </div>
                    </div>
                </div>

                {/* Form Actions */}
                <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-200">
                    <button
                        type="button"
                        onClick={handleCancel}
                        className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={isSubmitting}
                        className="px-4 py-2 text-sm font-medium text-white bg-purple-600 hover:bg-purple-700 rounded-lg shadow-sm transition-colors flex items-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
                    >
                        <Save size={16} />
                        {isSubmitting ? 'Saving...' : (isEditMode ? 'Update Asset' : 'Create Asset')}
                    </button>
                </div>
            </form>
        </div>
    );
}