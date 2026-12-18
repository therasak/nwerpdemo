import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import type { RootState } from "@store/index";
import axios from "axios";
import Constants from "@constants/api";
import { toast } from "react-toastify";
import { Plus, Edit, Trash2, Save, X } from "lucide-react";
import FullPageLoader from "@components/admin/FullPageLoader";
import DeleteConfirmationModal from "@components/admin/DeleteConfirmationModal";

interface PageFormat {
    _id: string;
    moduleName: string;
    formatNo: string;
    createdAt: string;
    isActive: boolean;
    formatDate?: string;
}

interface PageFormatFormData {
    moduleName: string;
    formatNo: string;
    isActive: boolean;
    formatDate?: string;
}

const PageFormats: React.FC = () => {
    const { token } = useSelector((state: RootState) => state.auth);

    const [formats, setFormats] = useState<PageFormat[]>([]);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);

    const [formData, setFormData] = useState<PageFormatFormData>({
        moduleName: "",
        formatNo: "",
        isActive: true,
        formatDate: new Date().toISOString().split("T")[0],
    });

    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [itemToDelete, setItemToDelete] = useState<PageFormat | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    useEffect(() => {
        fetchFormats();
    }, []);

    const fetchFormats = async () => {
        try {
            setIsLoading(true);

            const res = await axios.get(Constants.FETCH_PAGE_FORMATS_URL, {
                headers: { Authorization: `Bearer ${token}` },
            });

            setFormats(res.data.data || []);
        } catch (err) {
            toast.error("Failed to fetch formats");
        } finally {
            setIsLoading(false);
        }
    };

    const handleInputChange = (
        field: keyof PageFormatFormData,
        value: string | boolean
    ) => {
        setFormData((prev) => ({
            ...prev,
            [field]: value,
        }));
    };

    const validateForm = () => {
        if (!formData.moduleName.trim()) {
            toast.error("Module Name is required");
            return false;
        }

        if (!formData.formatNo.trim()) {
            toast.error("Format No is required");
            return false;
        }

        if (!formData.formatDate) {
            toast.error("Format Date is required");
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
                    `${Constants.UPDATE_PAGE_FORMAT_URL}/${editingId}`,
                    formData,
                    { headers: { Authorization: `Bearer ${token}` } }
                );

                toast.success("Format updated successfully");
            } else {
                await axios.post(Constants.CREATE_PAGE_FORMAT_URL, formData, {
                    headers: { Authorization: `Bearer ${token}` },
                });

                toast.success("Format created successfully");
            }

            resetForm();
            fetchFormats();
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Operation failed");
        } finally {
            setIsLoading(false);
        }
    };

    const handleEdit = (item: PageFormat) => {
        setEditingId(item._id);

        setFormData({
            moduleName: item.moduleName,
            formatNo: item.formatNo,
            isActive: item.isActive,
            formatDate: item.formatDate ? item.formatDate.split("T")[0] : "",
        });
    };

    const handleDeleteClick = (item: PageFormat) => {
        setItemToDelete(item);
        setShowDeleteModal(true);
    };

    const confirmDelete = async () => {
        if (!itemToDelete) return;

        try {
            setIsDeleting(true);

            await axios.delete(
                `${Constants.DELETE_PAGE_FORMAT_URL}/${itemToDelete._id}`,
                { headers: { Authorization: `Bearer ${token}` } }
            );

            toast.success("Format deleted successfully");

            fetchFormats();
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
            moduleName: "",
            formatNo: "",
            isActive: true,
            formatDate: new Date().toISOString().split("T")[0],
        });
    };

    return (
        <div className="space-y-4 bg-white min-h-screen">
            <div className="max-w-7xl mx-auto">
                <h1 className="text-2xl font-bold text-gray-900 mb-6">
                    PDF Format Configuration
                </h1>

                {/* Form */}
                <div className="bg-white rounded-lg border border-gray-200 p-6 mb-6">
                    <h2 className="text-lg font-semibold text-gray-900 mb-4">
                        {editingId ? "Edit Format" : "Add New Format"}
                    </h2>

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Module Name <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="text"
                                    value={formData.moduleName}
                                    onChange={(e) =>
                                        handleInputChange("moduleName", e.target.value)
                                    }
                                    readOnly
                                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                    placeholder="Enter module name"
                                    required
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Format No <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="text"
                                    value={formData.formatNo}
                                    onChange={(e) =>
                                        handleInputChange("formatNo", e.target.value)
                                    }
                                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-1 focus:ring-purple-600"
                                    placeholder="Enter format number"
                                    required
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Format Date <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="date"
                                    value={formData.formatDate}
                                    onChange={(e) =>
                                        handleInputChange("formatDate", e.target.value)
                                    }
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
                            {editingId && (
                                <button
                                    type="submit"
                                    disabled={isLoading}
                                    className="px-4 py-2 text-sm font-medium text-white bg-[#2baf5a] hover:bg-green-800 rounded-md flex items-center gap-2 disabled:opacity-50"
                                >
                                    {editingId ? <Save size={16} /> : <Plus size={16} />}
                                    {editingId ? "Update" : "Add"} Format
                                </button>
                            )}
                            {/* <button
                                type="submit"
                                disabled={isLoading}
                                className="px-4 py-2 text-sm font-medium text-white bg-[#2baf5a] hover:bg-green-800 rounded-md flex items-center gap-2 disabled:opacity-50"
                            >
                                {editingId ? <Save size={16} /> : <Plus size={16} />}
                                {editingId ? "Update" : "Add"} Format
                            </button> */}
                        </div>
                    </form>
                </div>

                {/* Table */}
                <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
                    <table className="w-full">
                        <thead className="bg-blue-200 uppercase text-xs font-semibold">
                            <tr>
                                <th className="px-4 py-3 text-left">#</th>
                                <th className="px-4 py-3 text-left">Module Name</th>
                                <th className="px-4 py-3 text-left">Format No</th>
                                <th className="px-4 py-3 text-left">Format Date</th>
                                <th className="px-4 py-3 text-left">Status</th>
                                {/* <th className="px-4 py-3 text-left">Created Date</th> */}
                                <th className="px-4 py-3 text-left">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                            {formats.map((item, index) => (
                                <tr key={item._id} className="hover:bg-gray-50">
                                    <td className="px-4 py-2 whitespace-nowrap text-sm text-gray-500 font-medium">
                                        {index + 1}
                                    </td>
                                    <td className="px-4 py-2 whitespace-nowrap text-sm text-gray-900">
                                        {item.moduleName}
                                    </td>
                                    <td className="px-4 py-2 whitespace-nowrap text-sm text-indigo-600 font-medium">
                                        {item.formatNo}
                                    </td>
                                    <td className="px-4 py-2 whitespace-nowrap text-sm text-gray-900">
                                        {item.formatDate ? new Date(item.formatDate).toLocaleDateString("en-IN") : "-"}
                                    </td>
                                    <td className="px-4 py-2 whitespace-nowrap font-medium">
                                        <span className={`px-2 py-1 text-xs rounded-full ${item.isActive
                                            ? "bg-green-100 text-green-800"
                                            : "bg-gray-100 text-gray-800"
                                            }`}>
                                            {item.isActive ? "Active" : "Inactive"}
                                        </span>
                                    </td>
                                    {/* <td className="px-4 py-2 whitespace-nowrap text-sm text-gray-900">
                                        {new Date(item.createdAt).toLocaleDateString('en-IN')}
                                    </td> */}
                                    <td className="px-4 py-2 whitespace-nowrap text-sm font-medium">
                                        <button
                                            onClick={() => handleEdit(item)}
                                            className="text-purple-600 hover:text-purple-900 mr-3"
                                        >
                                            <Edit size={18} />
                                        </button>
                                        <button
                                            onClick={() => handleDeleteClick(item)}
                                            className="text-red-600 hover:text-red-900"
                                        >
                                            <Trash2 size={18} />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                            {formats.length === 0 && (
                                <tr>
                                    <td colSpan={5} className="px-6 py-8 text-center text-gray-500 font-medium">
                                        No formats configured. Add one above.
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
                message={`Are you sure you want to delete the format "${itemToDelete?.formatNo}"? This action cannot be undone.`}
            />
        </div>
    );
};

export default PageFormats;