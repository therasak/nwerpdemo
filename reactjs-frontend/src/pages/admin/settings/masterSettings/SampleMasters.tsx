import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import type { RootState } from "@store/index";
import axios from "axios";
import Constants from "@constants/api";
import { toast } from "react-toastify";
import { Plus, Edit, Trash2, Save, X } from "lucide-react";
import FullPageLoader from "@components/admin/FullPageLoader";
import DeleteConfirmationModal from "@components/admin/DeleteConfirmationModal";

interface SampleMaster {
  _id: string;
  minRange: number;
  maxRange: number;
  variableSample: number;
  attributeSample: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

interface SampleMasterFormData {
  minRange: number;
  maxRange: number;
  variableSample: number;
  attributeSample: number;
  isActive: boolean;
}

const SampleMasters: React.FC = () => {
    const { token } = useSelector((state: RootState) => state.auth);
    const [sampleMasters, setSampleMasters] = useState<SampleMaster[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [formData, setFormData] = useState<SampleMasterFormData>({
        minRange: 0,
        maxRange: 0,
        variableSample: 0,
        attributeSample: 0,
        isActive: true,
    });
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [itemToDelete, setItemToDelete] = useState<SampleMaster | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    useEffect(() => {
        fetchSampleMasters();
    }, []);

    const fetchSampleMasters = async () => {
        try {
            setIsLoading(true);
            const response = await axios.get(Constants.FETCH_SAMPLE_MASTER_URL, {
                headers: { Authorization: `Bearer ${token}` },
            });
            setSampleMasters(response.data.data || []);
        } catch (error) {
            console.error("Error fetching sample masters:", error);
            toast.error("Failed to fetch sample masters");
        } finally {
            setIsLoading(false);
        }
    };

    const handleInputChange = (field: keyof SampleMasterFormData, value: string | number | boolean) => {
        setFormData(prev => ({
            ...prev,
            [field]: value
        }));
    };

    const validateForm = () => {
        if (formData.minRange < 0 || formData.maxRange <= formData.minRange) {
            toast.error("Max range must be greater than min range");
            return false;
        }
        if (formData.variableSample <= 0 || formData.attributeSample <= 0) {
            toast.error("Sample quantities must be greater than 0");
            return false;
        }
        return true;
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!validateForm()) return;

        try {
            setIsLoading(true);
            if (editingId) {
                await axios.put(
                    `${Constants.UPDATE_SAMPLE_MASTER_URL}/${editingId}`,
                    formData,
                    { headers: { Authorization: `Bearer ${token}` } }
                );
                toast.success("Sample master updated successfully");
            } else {
                await axios.post(
                    Constants.CREATE_SAMPLE_MASTER_URL,
                    formData,
                    { headers: { Authorization: `Bearer ${token}` } }
                );
                toast.success("Sample master created successfully");
            }

            resetForm();
            fetchSampleMasters();
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Operation failed");
        } finally {
            setIsLoading(false);
        }
    };

    const handleEdit = (master: SampleMaster) => {
        setEditingId(master._id);
        setFormData({
            minRange: master.minRange,
            maxRange: master.maxRange,
            variableSample: master.variableSample,
            attributeSample: master.attributeSample,
            isActive: master.isActive,
        });
    };

    const handleDeleteClick = (master: SampleMaster) => {
        setItemToDelete(master);
        setShowDeleteModal(true);
    };

    const confirmDelete = async () => {
        if (!itemToDelete) return;

        try {
            setIsDeleting(true);
            await axios.delete(
                `${Constants.DELETE_SAMPLE_MASTER_URL}/${itemToDelete._id}`,
                { headers: { Authorization: `Bearer ${token}` } }
            );

            toast.success("Sample master deleted successfully");
            fetchSampleMasters();
            setShowDeleteModal(false);
            setItemToDelete(null);
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Delete failed");
        } finally {
            setIsDeleting(false);
        }
    };

    const resetForm = () => {
        setEditingId(null);
        setFormData({
            minRange: 0,
            maxRange: 0,
            variableSample: 0,
            attributeSample: 0,
            isActive: true,
        });
    };

    return (
        <div className="space-y-4 bg-white min-h-screen">
            <div className="max-w-7xl mx-auto">
                <h1 className="text-2xl font-bold text-gray-900 mb-6">
                    Sample Quantity Master Configuration
                </h1>

                {/* Form */}
                <div className="bg-white rounded-lg border border-gray-200 p-6 mb-6">
                    <h2 className="text-lg font-semibold text-gray-900 mb-4">
                        {editingId ? "Edit Sample Master" : "Add New Sample Master"}
                    </h2>

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Min Range <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="number"
                                    min="0"
                                    value={formData.minRange}
                                    onChange={(e) => handleInputChange("minRange", Number(e.target.value))}
                                    onWheel={(e) => (e.target as HTMLInputElement).blur()}
                                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                    required
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Max Range <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="number"
                                    min="0"
                                    value={formData.maxRange}
                                    onChange={(e) => handleInputChange("maxRange", Number(e.target.value))}
                                    onWheel={(e) => (e.target as HTMLInputElement).blur()}
                                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                    required
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Variable Sample <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="number"
                                    min="1"
                                    max="25"
                                    value={formData.variableSample}
                                    onChange={(e) => handleInputChange("variableSample", Number(e.target.value))}
                                    onWheel={(e) => (e.target as HTMLInputElement).blur()}
                                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                    required
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Attribute Sample <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="number"
                                    min="1"
                                    value={formData.attributeSample}
                                    onChange={(e) => handleInputChange("attributeSample", Number(e.target.value))}
                                    onWheel={(e) => (e.target as HTMLInputElement).blur()}
                                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                    required
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                    Status
                                </label>

                                <label className="inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        className="sr-only peer"
                                        checked={formData.isActive}
                                        onChange={(e) =>
                                            handleInputChange("isActive", e.target.checked)
                                        }
                                    />

                                    <div className="relative w-11 h-6 bg-gray-200 peer-checked:bg-purple-600 rounded-full peer-focus:ring-2 peer-focus:ring-purple-600 transition">
                                        <div
                                            className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow-md transform transition-transform ${formData.isActive ? "translate-x-full" : ""
                                                }`}
                                        ></div>
                                    </div>

                                    <span className="ml-3 text-sm text-gray-700">
                                        {formData.isActive ? "Active" : "Inactive"}
                                    </span>
                                </label>
                            </div>
                        </div>

                        <div className="flex justify-end gap-3">
                            {editingId && (
                                <button
                                    type="button"
                                    onClick={resetForm}
                                    className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 flex items-center gap-2"
                                >
                                    <X size={16} /> Cancel
                                </button>
                            )}
                            <button
                                type="submit"
                                disabled={isLoading}
                                className="px-4 py-2 text-sm font-medium text-white bg-[#2baf5a] hover:bg-green-800 rounded-md flex items-center gap-2 disabled:opacity-50"
                            >
                                {editingId ? <Save size={16} /> : <Plus size={16} />}
                                {editingId ? "Update" : "Add"} Sample Master
                            </button>
                        </div>
                    </form>
                </div>

                {/* Table */}
                <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                    <table className="w-full">
                        <thead className="bg-blue-200 uppercase text-xs font-semibold">
                            <tr>
                                <th className="px-4 py-3 text-left">#</th>
                                <th className="px-4 py-3 text-left">Range</th>
                                <th className="px-4 py-3 text-left">Variable Sample</th>
                                <th className="px-4 py-3 text-left">Attribute Sample</th>
                                <th className="px-4 py-3 text-left">Status</th>
                                <th className="px-4 py-3 text-left">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                            {sampleMasters.map((master, index) => (
                                <tr key={master._id} className="hover:bg-gray-50">
                                    <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-500 font-medium">
                                        {index + 1}
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap text-sm text-indigo-600 font-medium">
                                        {master.minRange} - {master.maxRange}
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-500 font-medium">
                                        {master.variableSample}
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-500 font-medium">
                                        {master.attributeSample}
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap font-medium">
                                        <span className={`px-2 py-1 text-xs rounded-full ${master.isActive
                                            ? "bg-green-100 text-green-800"
                                            : "bg-gray-100 text-gray-800"
                                            }`}>
                                            {master.isActive ? "Active" : "Inactive"}
                                        </span>
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap text-sm font-medium">
                                        <button
                                            onClick={() => handleEdit(master)}
                                            className="text-purple-600 hover:text-purple-900 mr-3"
                                        >
                                            <Edit size={18} />
                                        </button>
                                        <button
                                            onClick={() => handleDeleteClick(master)}
                                            className="text-red-600 hover:text-red-900"
                                        >
                                            <Trash2 size={18} />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                            {sampleMasters.length === 0 && (
                                <tr>
                                    <td colSpan={5} className="px-6 py-8 text-center text-gray-500 font-medium">
                                        No sample masters configured. Add one above.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {isLoading && <FullPageLoader />}

            <DeleteConfirmationModal
                isOpen={showDeleteModal}
                onClose={() => setShowDeleteModal(false)}
                onConfirm={confirmDelete}
                isDeleting={isDeleting}
                title="Confirm Deletion"
                message={`Are you sure you want to delete the sample range ${itemToDelete?.minRange} - ${itemToDelete?.maxRange}? This action cannot be undone.`}
            >
            </DeleteConfirmationModal>
        </div >
    );
};

export default SampleMasters;