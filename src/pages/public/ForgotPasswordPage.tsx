import React, { useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../../config/supabase";
import { Input, Button, Alert, Card } from "../../components/ui";
import { Mail } from "lucide-react";

const ForgotPasswordPage: React.FC = () => {
    const [email, setEmail] = useState("");
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setMessage("");
        setError("");
        if (!email) {
            setError("Please enter your email address");
            return;
        }
        setLoading(true);
        const { error } = await supabase.auth.resetPasswordForEmail(email);
        setLoading(false);
        if (error) {
            setError(error.message || "Failed to send reset email");
        } else {
            setMessage("If an account exists for this email, a reset link has been sent.");
        }
    };

    return (
        <div className="min-h-screen bg-bg flex items-center justify-center px-4">
            <div className="w-full max-w-md">
                <Card>
                    <h1 className="text-2xl font-bold text-text mb-4 text-center">Forgot Password</h1>
                    <p className="mb-6 text-text-secondary text-center">
                        Enter your email address and we'll send you a link to reset your password.
                    </p>
                    {message && <Alert type="success" message={message} className="mb-4" />}
                    {error && <Alert type="error" message={error} className="mb-4" />}
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <Input
                            label="Email Address"
                            name="email"
                            type="email"
                            value={email}
                            onChange={e => setEmail(e.target.value)}
                            placeholder="your@email.com"
                            icon={<Mail className="w-5 h-5" />}
                            required
                            autoComplete="email"
                        />
                        <Button type="submit" loading={loading} fullWidth>
                            Send Reset Link
                        </Button>
                    </form>
                    <div className="mt-6 text-center text-sm text-text-secondary">
                        <Link to="/login" className="text-accent font-medium hover:underline">
                            Back to Login
                        </Link>
                    </div>
                </Card>
            </div>
        </div>
    );
};

export default ForgotPasswordPage;
