const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const User = require('@models/User');
const Role = require('@models/Role');

const createStaffUser = async (req, res) => {
    try {
        const {
            firstName,
            lastName,
            email,
            phone,
            gender,
            dateOfBirth,
            password,
            address,
            country,
            state,
            city,
            postalCode,
            roleId
        } = req.body;

        // const existingUser = await User.findOne({ email });
        // if (existingUser) {
        //     return res.status(400).json({
        //         success: false,
        //         message: 'Email is already registered'
        //     });
        // }

        const role = await Role.findById(roleId);
        if (!role) {
            return res.status(404).json({
                success: false,
                message: 'Role not found'
            });
        }

        const roleMap = {
            ADMIN: 1,
            STAFF: 2,
            USER: 3
        };

        const userType = roleMap[role.roleName] || 3

        // const hashedPassword = await bcrypt.hash(password, 10);

        const newUser = new User({
            firstName,
            lastName,
            email,
            phone,
            gender,
            dateOfBirth,
            password,
            address,
            country,
            state,
            city,
            postalCode,
            user_type: userType,
            roleId: roleId,
            profileImage: req.file ? req.file.path : null
        });

        await newUser.save();

        res.status(201).json({
            success: true,
            message: 'Staff user created successfully',
            data: {
                id: newUser._id,
                name: `${newUser.firstName} ${newUser.lastName}`,
                email: newUser.email,
                role: role.name,
                profileImage: newUser.profileImage
                    ? `${req.protocol}://${req.get('host')}/${newUser.profileImage.replace(/\\/g, '/')}`
                    : newUser.profileImageUrl
            }
        });

    } catch (err) {
        console.error('Staff creation error:', err);

        if (req.file && req.file.path) {
            try {
                fs.unlinkSync(req.file.path);
            } catch (fileErr) {
                console.error('Error cleaning up profile image:', fileErr);
            }
        }

        res.status(500).json({
            success: false,
            message: 'Error creating staff user',
            error: err.message
        });
    }
};

const listStaffUsers = async (req, res) => {
    try {
        let { page = 1, limit = 10, search = '' } = req.query;

        page = parseInt(page, 10);
        limit = parseInt(limit, 10);

        const query = { user_type: { $in: [1, 2, 3] } };

        if (search) {
            query.$or = [
                { firstName: { $regex: search, $options: 'i' } },
                { lastName: { $regex: search, $options: 'i' } },
                { email: { $regex: search, $options: 'i' } },
                { phone: { $regex: search, $options: 'i' } }
            ];
        }

        const total = await User.countDocuments(query);

        const users = await User.find(query)
            .populate('roleId', 'roleName')
            .sort({ firstName: 1 })
            .skip((page - 1) * limit)
            .limit(limit);

        const formattedUsers = users.map(user => ({
            id: user._id,
            firstName: user.firstName || '',
            lastName: user.lastName || '',
            email: user.email || '',
            phone: user.phone || '',
            gender: user.gender || '',
            dateOfBirth: user.dateOfBirth || null,
            address: user.address || '',
            roleid: user.roleId ? user.roleId._id.toString() : '',
            roleName: user.roleId ? user.roleId.roleName : 'N/A', // <-- Add role name here
            profileImage: user.profileImage
                ? `${req.protocol}://${req.get('host')}/${user.profileImage.replace(/\\/g, '/')}`
                : user.profileImageUrl || null,
            createdAt: user.createdAt,
        }));

        res.status(200).json({
            success: true,
            message: 'Staff users fetched successfully',
            data: {
                users: formattedUsers,
                pagination: {
                    total,
                    page,
                    limit,
                    totalPages: Math.ceil(total / limit)
                }
            }
        });
    } catch (err) {
        console.error('Error fetching staff users:', err);
        res.status(500).json({
            success: false,
            message: 'Error fetching staff users',
            error: err.message
        });
    }
};

const updateStaffUser = async (req, res) => {
    try {
        const { id } = req.params;
        const {
            firstName,
            lastName,
            email,
            phone,
            gender,
            dateOfBirth,
            password,
            address,
            country,
            state,
            city,
            postalCode,
            roleId
        } = req.body;

        // Check if the user exists
        const user = await User.findById(id);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'Staff user not found'
            });
        }

        // Check for email conflict if email is being updated
        if (email && email !== user.email) {
            const existingUser = await User.findOne({ email });
            if (existingUser) {
                return res.status(400).json({
                    success: false,
                    message: 'Email is already registered'
                });
            }
        }

        // Check role validity
        if (roleId) {
            const role = await Role.findById(roleId);
            if (!role) {
                return res.status(404).json({
                    success: false,
                    message: 'Role not found'
                });
            }
            user.roleId = roleId;
        }

        // Update fields
        user.firstName = firstName || user.firstName;
        user.lastName = lastName || user.lastName;
        user.email = email || user.email;
        user.phone = phone || user.phone;
        user.gender = gender || user.gender;
        user.dateOfBirth = dateOfBirth || user.dateOfBirth;
        user.address = address || user.address;
        user.country = country || user.country;
        user.state = state || user.state;
        user.city = city || user.city;
        user.postalCode = postalCode || user.postalCode;

        // Update password if provided
        if (password) {
            user.password = password || user.password;
        }

        // Update profile image if a new one is uploaded
        if (req.file) {
            if (user.profileImage && fs.existsSync(user.profileImage)) {
                fs.unlinkSync(user.profileImage); // Delete old image
            }
            user.profileImage = req.file.path;
        }

        await user.save();

        res.status(200).json({
            success: true,
            message: 'Staff user updated successfully',
            data: user
        });
    } catch (err) {
        console.error('Error updating staff user:', err);
        res.status(500).json({
            success: false,
            message: 'Error updating staff user',
            error: err.message
        });
    }
};

const deleteStaffUser = async (req, res) => {
    try {
        const { id } = req.params;

        const user = await User.findById(id);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'Staff user not found'
            });
        }

        await User.findByIdAndDelete(id);

        res.status(200).json({
            success: true,
            message: 'Staff user permanently deleted successfully'
        });
    } catch (err) {
        console.error('Error deleting staff user:', err);
        res.status(500).json({
            success: false,
            message: 'Error deleting staff user',
            error: err.message
        });
    }
};

const getRecentUserWithSearch = async (req, res) => {
    try {
        const { search = '', limit = 50 } = req.query;
        const numLimit = parseInt(limit);

        // Build query
        const query = {};

        // Add filters
        if (search) {
            query.$or = [
                { firstName: { $regex: search, $options: 'i' } },
                { lastName: { $regex: search, $options: 'i' } },
            ];
        }

        // Get all matching customers without pagination
        const users = await User.find(query, { firstName: 1, lastName: 1, _id: 1 })
            .sort({ createdAt: -1 })
            .limit(numLimit);

        const formattedUsers = users.map(m => ({
            userId: m._id,
            firstName: m.firstName,
            lastName: m.lastName
        }));

        res.status(200).json({
            success: true,
            message: 'Users fetched successfully',
            data: formattedUsers
        });
    } catch (err) {
        console.error('Error fetching users:', err);
        res.status(500).json({
            success: false,
            message: 'Error fetching users',
            error: err.message
        });
    }
};

module.exports = {
    createStaffUser,
    listStaffUsers,
    updateStaffUser,
    deleteStaffUser,
    getRecentUserWithSearch
};
