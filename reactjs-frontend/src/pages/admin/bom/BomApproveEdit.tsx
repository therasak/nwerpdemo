import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import Constants from '../../../constants/api';
import { toast } from 'react-toastify';
import { useSelector } from 'react-redux';
import type { RootState } from '../../../store';
import LoaderSpinner from '@components/admin/LoaderSpinner';
import BomApproveForm from './BomApproveForm';

// Defines the shape of the product data fetched from the API
interface IProduct {
    _id: string;
    item_type: 'Product' | 'Service';
    name: string;
    code: string;
    category?: { _id: string };
    brand?: { _id: string };
    unit?: { _id: string };
    selling_price: number;
    purchase_price: number;
    discount_type: 'Fixed' | 'Percentage';
    discount_value: number;
    tax?: { _id: string };
    barcode: string;
    alert_quantity: number;
    description: string;
    product_image: string;
    gallery_images: string[];
    updatedById: string;
}

// Defines the expected URL parameters
type ProductParams = {
    id: string;
};
type Supplier = {
    id: string;
    supplierName: string;
};
// type SupplierAPI = {
//     id: string;
//     supplier_name: string;
// };

export default function BomApproveEdit() {
    const { id } = useParams<ProductParams>();
    const { token } = useSelector((state: RootState) => state.auth);

    const [product, setProduct] = useState<IProduct | null>(null);
    const [loading, setLoading] = useState<boolean>(true);
    const [suppliers, _setSuppliers] = useState<Supplier[]>([]);

    useEffect(() => {
        const fetchProduct = async () => {
            try {
                const response = await axios.get<IProduct>(`${Constants.GET_PRODUCT_URL}/${id}`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });

                // const supliersResponse = await axios.get<{
                //     message: string;
                //     data: {
                //         suppliers: SupplierAPI[];
                //         pagination: {
                //             total: number;
                //             page: number;
                //             limit: number;
                //             totalPages: number;
                //         };
                //     };
                // }>(Constants.GET_SUPPLIERS_URL, {
                //     headers: {Authorization: `Bearer ${token}`}
                // });

                // const supplierData = supliersResponse.data.data.suppliers;
                // setSuppliers(
                //     supplierData.map((s) => ({
                //         id: s.id,
                //         supplierName: s.supplier_name
                //     }))
                // );

                setProduct(response.data);
            } catch (error) {
                console.error("Failed to fetch product data:", error);
                toast.error("Could not load product data.");
            } finally {
                setLoading(false);
            }
        };

        if (id) {
            fetchProduct();
        }
    }, [id, token]);

    if (loading) {
        return <div className="flex items-center justify-center h-screen"><LoaderSpinner /></div>;
    }

    if (!product) {
        return <div className="p-6 text-center text-red-500">Product not found.</div>;
    }

    return (
        <div className="p-4 bg-white border border-gray-200 rounded-lg ">
            <h1 className="text-2xl font-bold text-gray-950 mb-2">Approve BOM</h1>
            {/* Pass the typed product data to the form component */}
            <BomApproveForm
                productData={product}
                suppliers={suppliers}
            />
        </div>
    );
}