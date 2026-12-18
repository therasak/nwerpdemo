const { sendMail } = require("../utils/mailer");

const sendNotificationMail = async (req, res) => {
    try {
        const { to, subject, message } = req.body;

        // Validate required fields
        if (!to || !subject || !message) {
            return res.status(400).json({
                success: false,
                message: "to, subject and message are required",
            });
        }

        const mailOptions = {
            from: process.env.SMTP_EMAIL,
            to,
            subject,
            html: `
                <div style="font-family: Arial, sans-serif;">
                    <h2>${subject}</h2>

                    <p>${message}</p>

                    <br />

                    <p>
                        Regards,<br />
                        ERP System
                    </p>
                </div>
            `,
        };

        const result = await sendMail(mailOptions);

        return res.status(200).json({
            success: true,
            message: "Mail sent successfully",
            messageId: result.messageId,
        });

    } catch (error) {
        console.error("Send mail error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to send mail",
            error: error.message,
        });
    }
};

module.exports = {
    sendNotificationMail,
};