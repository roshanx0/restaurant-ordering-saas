import React, { useEffect, useMemo, useState } from "react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { subscribeToOrder, getOrderByNumber } from "../../services/restaurantService";

interface Props {
    restaurantId: string;
    orderNumber: string;
    onUpdate?: (order: any) => void;
}

const statusToMinutes: Record<string, number> = {
    pending: 18,
    accepted: 15,
    preparing: 8,
    ready: 0,
    completed: 0,
    cancelled: 0,
};

const OrderTracker: React.FC<Props> = ({ restaurantId, orderNumber, onUpdate }) => {
    const { t } = useTranslation();
    const [order, setOrder] = useState<any | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        if (!restaurantId || !orderNumber) return;

        setLoading(true);
        setError(null);
        let sub: any = null;
        try {
            console.debug("OrderTracker: subscribing", { restaurantId, orderNumber });
            sub = subscribeToOrder(restaurantId, orderNumber, (o, source) => {
                console.debug("OrderTracker: update received", o, source);
                setLoading(false);

                // If this is a realtime event and it's a final status, mark it so polling can stop
                const finalStatuses = ['completed', 'cancelled'];
                const eventStatus = o?.status;
                if (source === 'realtime' && eventStatus && finalStatuses.includes(eventStatus)) {
                    receivedRealtime.current = true;
                }

                // Always update local order state when payload arrives
                setOrder(o);

                // Previous value
                const prev = orderRef.current;
                const prevStatus = prev?.status;
                const newStatus = o?.status;

                // Notify parent on initial load or meaningful status transitions
                const notifyStatuses = ["accepted", "preparing", "ready", "completed", "cancelled"];
                const shouldNotify = !prev || (newStatus && newStatus !== prevStatus && notifyStatuses.includes(newStatus));

                if (shouldNotify && typeof onUpdate === "function") {
                    try {
                        onUpdate(o);
                    } catch (e) {
                        // ignore callback errors
                    }
                }

                // Keep ref in sync immediately
                orderRef.current = o;
            });
            console.debug("OrderTracker: subscribe returned", sub);
        } catch (e: any) {
            console.debug("OrderTracker: subscribe error", e);
            setError(e?.message || "Subscription failed");
            setLoading(false);
        }

        return () => {
            try {
                // @ts-ignore
                sub?.unsubscribe && sub.unsubscribe();
            } catch (e) {
                // ignore
            }
        };
    }, [restaurantId, orderNumber, onUpdate, attempt]);

    const orderRef = useRef<any | null>(order);
    // keep ref in sync after renders
    useEffect(() => {
        orderRef.current = order;
    }, [order]);

    // Short-poll fallback: poll until realtime event received or status becomes final
    const pollRef = useRef<number | null>(null);
    const receivedRealtime = useRef(false);

    useEffect(() => {
        // stop any existing poll
        if (pollRef.current) {
            window.clearInterval(pollRef.current);
            pollRef.current = null;
        }

        const shouldStartPolling = true; // always start short-poll until realtime proves itself
        if (!restaurantId || !orderNumber || !shouldStartPolling) return;

        const poll = async () => {
            try {
                if (receivedRealtime.current) return;
                const o = await getOrderByNumber(restaurantId, orderNumber);
                if (o) {
                    // update local state if changed
                    const prev = orderRef.current;
                    if (!prev || prev.status !== o.status || (o.updated_at && o.updated_at !== prev.updated_at)) {
                        setOrder(o);
                    }

                    // notify parent for important statuses
                    const notifyStatuses = ["accepted", "preparing", "ready", "completed", "cancelled"];
                    if ((!prev || prev.status !== o.status) && notifyStatuses.includes(o.status)) {
                        if (typeof onUpdate === "function") {
                            try { onUpdate(o); } catch (e) { }
                        }
                    }

                    // stop polling only when order reaches a final/terminal status
                    if (['completed', 'cancelled'].includes(o.status)) {
                        // final or important state: stop polling
                        if (pollRef.current) {
                            window.clearInterval(pollRef.current);
                            pollRef.current = null;
                        }
                    }
                }
            } catch (e) {
                console.debug('OrderTracker poll error', e);
            }
        };

        // run immediately then at interval
        poll();
        // Poll every 3000ms to reduce request frequency while remaining responsive
        pollRef.current = window.setInterval(poll, 10000);

        return () => {
            if (pollRef.current) {
                window.clearInterval(pollRef.current);
                pollRef.current = null;
            }
        };
    }, [restaurantId, orderNumber, onUpdate]);

    const handleRetry = () => {
        setAttempt((a) => a + 1);
        setLoading(true);
    };


    const etaText = useMemo(() => {
        if (!order) return "";
        const status = order.status || "pending";
        if (status === "ready") return t('orderTracker.ready', 'Ready for pickup');
        if (status === "completed") return t('orderTracker.completed', 'Completed');
        if (status === "cancelled") return t('orderTracker.cancelled', 'Cancelled');

        const minutes = statusToMinutes[status] ?? 15;
        const created = order.created_at ? new Date(order.created_at) : new Date();
        const target = new Date(created.getTime() + minutes * 60 * 1000);
        const now = new Date();
        const remaining = Math.max(0, Math.round((target.getTime() - now.getTime()) / 60000));

        if (remaining <= 0) return t('orderTracker.arrivingSoon', 'Arriving soon');
        return t('orderTracker.eta', { minutes: remaining, defaultValue: `${remaining} min` });
    }, [order, t]);

    if (loading) {
        return (
            <div className="w-full text-left text-sm text-text-secondary mt-2">
                {t('orderTracker.loading', 'Loading order status...')}
                {error && (
                    <div className="mt-2 text-xs text-error">
                        {error}
                        <button onClick={handleRetry} className="ml-3 underline">
                            {t('orderTracker.retry', 'Retry')}
                        </button>
                    </div>
                )}
            </div>
        );
    }

    if (!order) {
        return (
            <div className="w-full text-left text-sm text-text-secondary mt-2">
                {t('orderTracker.notFound', 'Order not found')}
            </div>
        );
    }

    return (
        <div className="w-full mt-3">
            <div className="flex items-center justify-between">
                <div className="text-sm text-text-secondary">
                    {t('orderTracker.status', 'Status')}: <span className="font-semibold text-text">{order.status}</span>
                </div>
                <div className="text-sm text-text-secondary">{etaText}</div>
            </div>

            <div className="w-full bg-bg-subtle rounded-full h-2 mt-3 overflow-hidden">
                <div
                    className="h-2 bg-accent"
                    style={{ width: order.status === 'ready' || order.status === 'completed' ? '100%' : order.status === 'preparing' ? '60%' : order.status === 'accepted' ? '35%' : '10%' }}
                />
            </div>
        </div>
    );
};

export default OrderTracker;
