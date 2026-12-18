import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import WorkFlowForm from "./WorkFlowForm";
import axios from "axios";
import Constants from "@constants/api";
import type { RootState } from "@store/index";
import { useSelector } from "react-redux";

type ProductParams = {
    id: string;
};

type ProductData = {
    _id: string;
    name: string;
    code: string;
    category: {
        category_name: string;
    };
    // Add workflow steps if they exist in your backend response
    workflow_steps?: string[];
};

const WorkFlowChartEdit = () => {
    const { token } = useSelector((state: RootState) => state.auth);
    // const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);
    const { id } = useParams<ProductParams>();

    const [productData, setProductData] = useState<ProductData | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const fetchProductData = async () => {
            if (!id || !token) return;

            try {
                setIsLoading(true);
                setError(null);

                const response = await axios.get<ProductData>(
                    `${Constants.GET_PRODUCT_URL}/${id}`,
                    {
                        headers: { 'Authorization': `Bearer ${token}` }
                    }
                );

                const data = response.data;
                setProductData(data);
            } catch (error) {
                console.error("Failed to fetch product data:", error);
                setError("Failed to load product data");
            } finally {
                setIsLoading(false);
            }
        };

        fetchProductData();
    }, [id, token]);

    if (isLoading) {
        return (
            <div className="p-4  min-h-screen">
                <h1 className="text-2xl font-semibold mb-4">Edit Work Flow Chart</h1>
                <div className="bg-white p-8 rounded-lg shadow">
                    <div className="text-center">Loading product data...</div>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="p-4  min-h-screen">
                <h1 className="text-2xl font-semibold mb-4">Edit Work Flow Chart</h1>
                <div className="bg-white p-8 rounded-lg shadow">
                    <div className="text-center text-red-500">{error}</div>
                </div>
            </div>
        );
    }

    return (
        <div className="p-4 min-h-screen">
            <h1 className="text-2xl font-semibold mb-4">Edit Work Flow Chart</h1>

            {/* Display product info if needed */}
            {productData && (
                <div className="mb-4 p-3 bg-white rounded-lg shadow">
                    <h2 className="text-lg font-medium">Product Information</h2>
                    <p><span className="font-semibold">Name:</span> {productData.name}</p>
                    <p><span className="font-semibold">Code:</span> {productData.code}</p>
                    <p><span className="font-semibold">Category:</span> {productData.category?.category_name}</p>
                </div>
            )}

            {/* Pass the initial steps if they exist in productData */}
            <WorkFlowForm
                id={id}
                initialSteps={
                    productData?.workflow_steps?.map((step, index) => ({
                        opertaion_no: index + 1,
                        step,
                        operation_img: undefined
                    })) || []
                }
                product_code={productData?.code || ""}
            />

        </div>
    );
};

export default WorkFlowChartEdit;