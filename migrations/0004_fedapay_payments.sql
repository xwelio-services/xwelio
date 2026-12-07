-- FedaPay checkout: separate confirmed amount from customer-proposed amount.
ALTER TABLE service_requests ADD COLUMN final_payment_amount_xof INTEGER;
ALTER TABLE service_requests ADD COLUMN fedapay_transaction_id TEXT;
