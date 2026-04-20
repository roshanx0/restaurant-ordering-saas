import React, { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { supabase } from "../../config/supabase";
import { Input, Button, Alert, Card } from "../../components/ui";
import { Lock } from "lucide-react";

function useQuery() {
    return new URLSearchParams(useLocation().search);
}

const ResetPasswordPage: React.FC = () => {
    const query = useQuery();
    const navigate = useNavigate();
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const accessToken = query.get("access_token");

    useEffect(() => {
        if (!accessToken) {
            setError("Invalid or missing reset token.");
        }
    }, [accessToken]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError("");
        setMessage("");
        if (!password || !confirmPassword) {
            setError("Please enter and confirm your new password.");
            return;
        }
        if (password !== confirmPassword) {
            setError("Passwords do not match.");
            return;
        }
        if (!accessToken) {
            setError("Invalid or missing reset token.");
            return;
        }
        setLoading(true);
        // Remove accessToken from options, only use known properties
        const { error } = await supabase.auth.updateUser({ password });
        setLoading(false);
        if (error) {
            setError(error.message || "Failed to reset password.");
        } else {
            setMessage("Password reset successful! You can now log in.");
            setTimeout(() => navigate("/login"), 2000);
        }
    };

    return (
        <div className="min-h-screen bg-bg flex items-center justify-center px-4">
            <div className="w-full max-w-md">
                <Card>
                    <h1 className="text-2xl font-bold text-text mb-4 text-center">Reset Password</h1>
                    <p className="mb-6 text-text-secondary text-center">
                        Enter your new password below.
                    </p>
                    {message && <Alert type="success" message={message} className="mb-4" />}
                    {error && <Alert type="error" message={error} className="mb-4" />}
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <Input
                            label="New Password"
                            name="password"
                            type="password"
                            value={password}
                            onChange={e => setPassword(e.target.value)}
                            placeholder="Enter new password"
                            icon={<Lock className="w-5 h-5" />}
                            required
                            autoComplete="new-password"
                        />
                        <Input
                            label="Confirm Password"
                            name="confirmPassword"
                            type="password"
                            value={confirmPassword}
                            onChange={e => setConfirmPassword(e.target.value)}
                            placeholder="Confirm new password"
                            icon={<Lock className="w-5 h-5" />}
                            required
                            autoComplete="new-password"
                        />
                        <Button type="submit" loading={loading} fullWidth>
                            Reset Password
                        </Button>
                    </form>
                </Card>
            </div>
        </div>
    );
};

export default ResetPasswordPage;
