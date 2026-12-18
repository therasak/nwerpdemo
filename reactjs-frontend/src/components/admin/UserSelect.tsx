// components/admin/UserSelect.tsx
import React from 'react';
import AsyncSelect from 'react-select/async';
import axios from 'axios';
import Constants from '@constants/api';
import { useSelector } from 'react-redux';
import type { RootState } from '@store/index';

export interface UserOption {
    id: string;
    firstName: string;
    lastName: string;
    email?: string;
}

interface UserSelectProps {
    value: UserOption | null;
    onChange: (user: UserOption | null) => void;
    placeholder?: string;
    isClearable?: boolean;
    className?: string;
    label?: string;
    required?: boolean;
    error?: string;
    disabled?: boolean;
}

const UserSelect: React.FC<UserSelectProps> = ({
    value,
    onChange,
    placeholder = "Search and select user...",
    isClearable = true,
    className = "",
    label = "User",
    required = false,
    error,
    disabled = false
}) => {
    const { token } = useSelector((state: RootState) => state.auth);

    const loadUserOptions = async (inputValue: string): Promise<UserOption[]> => {
        if (!token) return [];

        try {
            const response = await axios.get(`${Constants.GET_RECENT_USERS_WITH_SEARCH_URL}`, {
                params: {
                    search: inputValue || undefined,
                    limit: 50,
                    page: 1
                },
                headers: { 'Authorization': `Bearer ${token}` }
            });

            const users = response.data.data || [];

            return users.map((user: any) => ({
                id: user.userId || user.id,
                firstName: user.firstName || '',
                lastName: user.lastName || '',
                email: user.email || ''
            }));
        } catch (error) {
            console.error("Error fetching Users:", error);
            return [];
        }
    };

    const getOptionLabel = (option: UserOption) => {
        const name = `${option.firstName} ${option.lastName}`.trim();
        return name || option.email || 'Unknown User';
    };

    return (
        <div className={className}>
            {label && (
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                    {label} {required && <span className="text-red-500">*</span>}
                </label>
            )}
            <AsyncSelect
                cacheOptions
                loadOptions={loadUserOptions}
                defaultOptions
                value={value}
                onChange={onChange}
                placeholder={placeholder}
                isClearable={isClearable}
                isDisabled={disabled}
                noOptionsMessage={({ inputValue }) =>
                    inputValue ? "No users found" : "Type to search users"
                }
                getOptionLabel={getOptionLabel}
                getOptionValue={(option) => option.id}
                className="react-select-container w-sm"
                classNamePrefix="react-select"
                styles={{
                    control: (base) => ({
                        ...base,
                        borderColor: error ? '#ef4444' : '#d1d5db',
                        boxShadow: "none",
                        '&:hover': {
                            borderColor: error ? '#ef4444' : '#7539ff',
                        },
                        '&.react-select__control--is-focused': {
                            borderColor: error ? '#ef4444' : '#7539ff',
                            borderWidth: "2px",
                            boxShadow: "none",
                        },
                        borderRadius: "8px",
                        minHeight: "41px",
                        backgroundColor: disabled ? '#f3f4f6' : 'white',
                    }),
                    option: (base, state) => ({
                        ...base,
                        backgroundColor: state.isSelected ? '#7539ff' : state.isFocused ? '#f3f0ff' : 'white',
                        color: state.isSelected ? 'white' : '#374151',
                        cursor: 'pointer',
                        '&:active': {
                            backgroundColor: state.isSelected ? '#7539ff' : '#e9e3ff',
                        },
                    }),
                    menu: (base) => ({
                        ...base,
                        zIndex: 50,
                    })
                }}
            />
            {error && <span className="text-red-500 text-sm mt-1">{error}</span>}
        </div>
    );
};

export default UserSelect;