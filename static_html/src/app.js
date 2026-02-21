        // ===========================================
        // REALISTIC NAME POOLS (Spider/BIRD inspired)
        // ===========================================
        const NAME_POOLS = {
            // Schema/Database names (from common domains)
            schemas: [
                'sales', 'inventory', 'analytics', 'reporting', 'staging', 'raw_data',
                'dw', 'mart', 'public', 'core', 'finance', 'hr', 'operations', 'marketing',
                'events', 'logs', 'archive', 'temp', 'shared', 'external'
            ],

            // Table names (from Spider/BIRD patterns)
            tables: [
                // People/Users
                'users', 'customers', 'employees', 'members', 'contacts', 'accounts', 'profiles',
                'students', 'teachers', 'doctors', 'patients', 'drivers', 'vendors', 'suppliers',
                // Transactions
                'orders', 'transactions', 'payments', 'invoices', 'shipments', 'deliveries',
                'purchases', 'refunds', 'transfers', 'bookings', 'reservations',
                // Products/Items
                'products', 'items', 'inventory', 'stock', 'catalog', 'categories', 'brands',
                'services', 'subscriptions', 'plans', 'packages', 'offers',
                // Events/Activities
                'events', 'activities', 'sessions', 'visits', 'clicks', 'logs', 'audits',
                'reviews', 'ratings', 'comments', 'feedback', 'tickets', 'issues',
                // Locations
                'locations', 'addresses', 'cities', 'regions', 'countries', 'stores', 'branches',
                'warehouses', 'facilities', 'venues', 'stations',
                // Time-based
                'dates', 'periods', 'schedules', 'appointments', 'shifts', 'calendars',
                // Relationships
                'order_items', 'user_roles', 'product_categories', 'customer_addresses',
                'employee_departments', 'transaction_details', 'booking_services'
            ],

            // Column names (from Spider/BIRD patterns)
            columns: [
                // IDs
                'id', 'user_id', 'customer_id', 'order_id', 'product_id', 'account_id',
                'transaction_id', 'item_id', 'category_id', 'store_id', 'employee_id',
                // Names
                'name', 'first_name', 'last_name', 'full_name', 'display_name', 'username',
                'title', 'label', 'description', 'code', 'sku', 'slug',
                // Contact
                'email', 'phone', 'mobile', 'address', 'city', 'state', 'country', 'zip_code',
                'postal_code', 'street', 'region', 'timezone',
                // Dates
                'created_at', 'updated_at', 'deleted_at', 'date', 'start_date', 'end_date',
                'order_date', 'ship_date', 'due_date', 'birth_date', 'hire_date', 'timestamp',
                // Numbers
                'amount', 'total', 'subtotal', 'price', 'cost', 'quantity', 'count', 'balance',
                'discount', 'tax', 'fee', 'rate', 'score', 'rating', 'rank', 'level', 'points',
                // Status
                'status', 'state', 'type', 'category', 'priority', 'is_active', 'is_deleted',
                'is_verified', 'is_enabled', 'flag', 'mode', 'role', 'permission',
                // Text
                'notes', 'comment', 'message', 'content', 'body', 'summary', 'details',
                // Foreign keys
                'parent_id', 'ref_id', 'source_id', 'target_id', 'owner_id', 'manager_id'
            ],

            // Alias patterns
            aliases: ['a', 'b', 'c', 'd', 'e', 't', 'u', 'o', 'p', 's', 'x', 'y', 'z',
                      't1', 't2', 't3', 'src', 'tgt', 'tmp', 'main', 'sub', 'cte']
        };

        // State
        let pyodide = null;
        let currentMappings = {};
        let isReady = false;
        let namingMode = 'classified'; // 'classified', 'realistic', or 'simple'

        // DOM
        const statusDot = document.getElementById('statusDot');
        const statusText = document.getElementById('statusText');
        const loadingBanner = document.getElementById('loadingBanner');
        const loadingText = document.getElementById('loadingText');
        const progressFill = document.getElementById('progressFill');
        const anonymizeBtn = document.getElementById('anonymizeBtn');
        const restoreBtn = document.getElementById('restoreBtn');
        const errorMsg = document.getElementById('errorMsg');

        function setProgress(pct, text) {
            progressFill.style.width = pct + '%';
            loadingText.textContent = text;
        }

        function setNamingMode(mode) {
            namingMode = mode;
            document.getElementById('modeClassified').classList.toggle('active', mode === 'classified');
            document.getElementById('modeRealistic').classList.toggle('active', mode === 'realistic');
            document.getElementById('modeSimple').classList.toggle('active', mode === 'simple');
        }

        // Generate realistic name based on type and index
        function getRealisticName(type, index, usedNames) {
            const pool = NAME_POOLS[type] || NAME_POOLS.columns;
            // Try to find unused name
            for (let i = 0; i < pool.length; i++) {
                const idx = (index + i) % pool.length;
                const name = pool[idx];
                if (!usedNames.has(name)) {
                    usedNames.add(name);
                    return name;
                }
            }
            // Fallback: add suffix
            const baseName = pool[index % pool.length];
            let suffix = 2;
            while (usedNames.has(`${baseName}_${suffix}`)) suffix++;
            const finalName = `${baseName}_${suffix}`;
            usedNames.add(finalName);
            return finalName;
        }

        // Initialize
        async function init() {
            try {
                setProgress(10, 'Loading Pyodide runtime...');
                statusText.textContent = 'Loading...';

                // {{PYODIDE_LOADER}}

                await pyodide.runPythonAsync(`
{{PYTHON_CODE}}
`);

                setProgress(100, 'Ready!');
                setTimeout(() => loadingBanner.classList.add('hidden'), 500);
                statusDot.classList.add('ready');
                statusText.textContent = 'Ready';
                anonymizeBtn.disabled = false;
                isReady = true;

            } catch (err) {
                console.error('Init error:', err);
                statusDot.classList.add('error');
                statusText.textContent = 'Error';
                loadingText.textContent = 'Failed: ' + err.message;
                progressFill.style.background = '#ef4444';
            }
        }

        // Anonymize
        async function anonymize() {
            if (!isReady) return;

            const sql = document.getElementById('inputSql').value.trim();
            if (!sql) { showError('Please enter SQL'); return; }

            const dialect = document.getElementById('dialectSelect').value;
            const keepComments = document.getElementById('keepComments').checked;

            try {
                hideError();
                anonymizeBtn.disabled = true;
                anonymizeBtn.textContent = '⏳ Processing...';

                // Step 1: Extract identifiers
                const escaped = sql.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"""/g, '\\"\\"\\"');
                const extractResult = await pyodide.runPythonAsync(
                    `parse_and_extract('''${escaped}''', '${dialect}')`
                );
                const extracted = JSON.parse(extractResult);

                if (extracted.error) { showError(extracted.error); return; }

                // Step 2: Generate mappings (JS side for realistic names)
                const ids = extracted.identifiers;
                const mappings = {};
                const usedNames = { schemas: new Set(), tables: new Set(), columns: new Set(), aliases: new Set() };

                // Ensure arrays exist (for backward compatibility)
                ids.indexes = ids.indexes || [];
                ids.constraints = ids.constraints || [];

                if (namingMode === 'classified') {
                    // Classified mode: sch_N, tbl_N, col_N, alias_N, idx_N, cst_N
                    ids.schemas.sort().forEach((name, i) => {
                        mappings[name] = `sch_${i + 1}`;
                    });
                    ids.tables.sort().forEach((name, i) => {
                        mappings[name] = `tbl_${i + 1}`;
                    });
                    ids.columns.sort().forEach((name, i) => {
                        mappings[name] = `col_${i + 1}`;
                    });
                    ids.aliases.sort().forEach((name, i) => {
                        mappings[name] = `alias_${i + 1}`;
                    });
                    ids.indexes.sort().forEach((name, i) => {
                        mappings[name] = `idx_${i + 1}`;
                    });
                    ids.constraints.sort().forEach((name, i) => {
                        mappings[name] = `cst_${i + 1}`;
                    });
                } else if (namingMode === 'realistic') {
                    // Realistic mode: names from Spider/BIRD datasets
                    ids.schemas.sort().forEach((name, i) => {
                        mappings[name] = getRealisticName('schemas', i, usedNames.schemas);
                    });
                    ids.tables.sort().forEach((name, i) => {
                        mappings[name] = getRealisticName('tables', i, usedNames.tables);
                    });
                    ids.columns.sort().forEach((name, i) => {
                        mappings[name] = getRealisticName('columns', i, usedNames.columns);
                    });
                    ids.aliases.sort().forEach((name, i) => {
                        mappings[name] = getRealisticName('aliases', i, usedNames.aliases);
                    });
                    // For indexes/constraints in realistic mode, use simple naming
                    ids.indexes.sort().forEach((name, i) => {
                        mappings[name] = `idx_${i + 1}`;
                    });
                    ids.constraints.sort().forEach((name, i) => {
                        mappings[name] = `fk_${i + 1}`;
                    });
                } else {
                    // Simple mode: anon_0, anon_1, etc.
                    const allIds = [...ids.schemas, ...ids.tables, ...ids.columns, ...ids.aliases, ...ids.indexes, ...ids.constraints];
                    const unique = [...new Set(allIds)].sort();
                    unique.forEach((name, i) => { mappings[name] = `anon_${i}`; });
                }

                // Step 3: Apply mappings
                const mappingsJson = JSON.stringify(mappings).replace(/'/g, "\\'");
                const anonSql = await pyodide.runPythonAsync(
                    `apply_mappings('''${escaped}''', json.loads('${mappingsJson}'), '${dialect}', ${keepComments ? 'True' : 'False'})`
                );

                document.getElementById('outputSql').value = anonSql;
                currentMappings = mappings;

                updateMappingsTable(mappings);
                updateInfoBadges(extracted.info);
                showDiffPanel(mappings);
                restoreBtn.disabled = false;

            } catch (err) {
                showError(err.message);
            } finally {
                anonymizeBtn.disabled = false;
                anonymizeBtn.textContent = '🎭 Anonymize';
            }
        }

        // Restore
        async function restore() {
            if (!isReady || Object.keys(currentMappings).length === 0) return;

            // Read from inputSql - where user pastes AI's modified SQL with anonymized names
            const sql = document.getElementById('inputSql').value.trim();
            if (!sql) return;

            const dialect = document.getElementById('dialectSelect').value;
            const keepComments = document.getElementById('keepComments').checked;

            try {
                hideError();
                restoreBtn.disabled = true;
                restoreBtn.textContent = '⏳ Processing...';

                // Reverse mappings: col_1 → original_name, tbl_1 → original_table, etc.
                const reverse = {};
                for (const [orig, anon] of Object.entries(currentMappings)) {
                    reverse[anon] = orig;
                }

                const escaped = sql.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"""/g, '\\"\\"\\"');
                const reverseJson = JSON.stringify(reverse).replace(/'/g, "\\'");

                const result = await pyodide.runPythonAsync(
                    `apply_mappings('''${escaped}''', json.loads('${reverseJson}'), '${dialect}', ${keepComments ? 'True' : 'False'})`
                );

                // Write restored SQL to outputSql (right panel)
                document.getElementById('outputSql').value = result;

            } catch (err) {
                showError(err.message);
            } finally {
                restoreBtn.disabled = false;
                restoreBtn.textContent = '🔓 Restore';
            }
        }

        // UI helpers
        function updateMappingsTable(mappings) {
            const tbody = document.getElementById('mappingsBody');
            tbody.innerHTML = '';
            for (const [orig, anon] of Object.entries(mappings)) {
                tbody.innerHTML += `<tr><td><code>${escHtml(orig)}</code></td><td><code>${escHtml(anon)}</code></td></tr>`;
            }
            document.getElementById('mappingsSection').classList.toggle('hidden', Object.keys(mappings).length === 0);
        }

        function updateInfoBadges(info) {
            document.getElementById('infoTables').textContent = (info.tables || []).length;
            document.getElementById('infoCols').textContent = (info.columns || []).length;
            document.getElementById('badgeJoins').textContent = info.joins ? '✓ JOINs' : 'No JOINs';
            document.getElementById('badgeCte').textContent = info.cte ? '✓ CTEs' : 'No CTEs';
            // Show statement type if DDL
            if (info.stmt_type && !['Select'].includes(info.stmt_type)) {
                document.getElementById('badgeCte').textContent = info.stmt_type;
            }
            document.getElementById('infoBadges').classList.remove('hidden');
        }

        function showError(msg) {
            // Parse common sqlglot errors and provide user-friendly messages
            let friendlyMsg = msg;
            if (msg.includes('Invalid expression') || msg.includes('Unexpected token')) {
                friendlyMsg = '❌ SQL Syntax Error - Check for missing keywords, parentheses, or commas';
            } else if (msg.includes('Expected')) {
                friendlyMsg = '❌ Syntax Error - ' + msg.replace(/.*Expected/, 'Expected');
            } else if (msg.toLowerCase().includes('dialect')) {
                friendlyMsg = '❌ Dialect Error - Try selecting a different SQL dialect that matches your query';
            } else if (msg.includes('Unsupported')) {
                friendlyMsg = '⚠️ Unsupported Syntax - This SQL construct may not be fully supported. Try a different dialect.';
            } else if (msg.includes('parse')) {
                friendlyMsg = '❌ Parse Error - Could not parse SQL. Check for syntax errors.';
            }
            errorMsg.textContent = friendlyMsg;
            errorMsg.classList.add('show');
        }
        function hideError() { errorMsg.classList.remove('show'); }
        function escHtml(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

        function copyText(id) {
            document.getElementById(id).select();
            document.execCommand('copy');
            const toast = document.getElementById('copyToast');
            toast.classList.add('show');
            setTimeout(() => toast.classList.remove('show'), 2000);
        }

        function exportMappings(format) {
            if (Object.keys(currentMappings).length === 0) { showError('No mappings'); return; }
            let content, filename;
            if (format === 'json') {
                content = JSON.stringify(currentMappings, null, 2);
                filename = 'sql_mappings.json';
            } else {
                content = 'original,anonymized\n' + Object.entries(currentMappings).map(([k,v]) => `"${k}","${v}"`).join('\n');
                filename = 'sql_mappings.csv';
            }
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob([content], { type: 'text/plain' }));
            a.download = filename;
            a.click();
        }

        // ==========================================
        // TUTORIAL SQL EXAMPLES
        // ==========================================
        const SQL_EXAMPLES = {
            basic: {
                sql: `-- Order details query with customer and shipping information\nSELECT o.order_id, o.order_date, o.status, c.customer_id, c.first_name, c.last_name, c.email, c.phone_number, o.shipping_address, o.shipping_city, o.shipping_state, o.shipping_zip, o.total_amount, o.discount_applied, o.payment_method FROM ecommerce_prod.orders o JOIN ecommerce_prod.customers c ON o.customer_id = c.customer_id WHERE o.order_date >= '2025-01-01' AND o.status IN ('shipped', 'delivered') AND o.total_amount > 50.00 ORDER BY o.order_date DESC LIMIT 500`,
                dialect: 'postgres'
            },
            join: {
                sql: `-- Payment fraud detection: flag suspicious transactions by cross-referencing orders, payments, and user history\nSELECT p.payment_id, p.transaction_ref, p.amount, p.currency, p.payment_method, p.card_last_four, p.billing_zip, o.order_id, o.order_date, o.shipping_address, o.shipping_city, c.customer_id, c.email, c.phone_number, c.account_created_at, c.risk_score, COUNT(pr.payment_id) AS prior_chargebacks, MAX(pr.created_at) AS last_chargeback_date FROM finance_prod.payments p JOIN ecommerce_prod.orders o ON p.order_id = o.order_id JOIN ecommerce_prod.customers c ON o.customer_id = c.customer_id LEFT JOIN finance_prod.payment_reversals pr ON c.customer_id = pr.customer_id AND pr.reversal_type = 'chargeback' WHERE p.created_at >= NOW() - INTERVAL '24 hours' AND (p.amount > 500.00 OR c.risk_score > 75) GROUP BY p.payment_id, p.transaction_ref, p.amount, p.currency, p.payment_method, p.card_last_four, p.billing_zip, o.order_id, o.order_date, o.shipping_address, o.shipping_city, c.customer_id, c.email, c.phone_number, c.account_created_at, c.risk_score HAVING COUNT(pr.payment_id) > 0 OR p.amount > 1000.00 ORDER BY p.amount DESC`,
                dialect: 'postgres'
            },
            leftjoin: {
                sql: `-- Inventory tracking: current stock levels with pending shipments and warehouse capacity\nSELECT w.warehouse_id, w.warehouse_name, w.region, w.city, p.product_id, p.product_name, p.sku, i.quantity_on_hand, i.reorder_point, i.last_restocked_at, COALESCE(s.pending_inbound, 0) AS pending_inbound, COALESCE(s.pending_outbound, 0) AS pending_outbound, i.quantity_on_hand + COALESCE(s.pending_inbound, 0) - COALESCE(s.pending_outbound, 0) AS projected_stock FROM operations_prod.warehouses w LEFT JOIN operations_prod.inventory i ON w.warehouse_id = i.warehouse_id LEFT JOIN ecommerce_prod.products p ON i.product_id = p.product_id LEFT JOIN (SELECT warehouse_id, product_id, SUM(CASE WHEN direction = 'inbound' THEN quantity ELSE 0 END) AS pending_inbound, SUM(CASE WHEN direction = 'outbound' THEN quantity ELSE 0 END) AS pending_outbound FROM operations_prod.shipments WHERE status = 'in_transit' GROUP BY warehouse_id, product_id) s ON i.warehouse_id = s.warehouse_id AND i.product_id = s.product_id WHERE w.is_active = true ORDER BY w.region, w.warehouse_name, p.product_name`,
                dialect: 'postgres'
            },
            groupby: {
                sql: `-- Revenue analysis by product category and region with year-over-year comparison\nSELECT p.category, p.subcategory, c.region, c.country, EXTRACT(YEAR FROM o.order_date) AS order_year, EXTRACT(QUARTER FROM o.order_date) AS order_quarter, COUNT(DISTINCT o.order_id) AS total_orders, COUNT(DISTINCT o.customer_id) AS unique_customers, SUM(oi.quantity) AS units_sold, SUM(oi.quantity * oi.unit_price) AS gross_revenue, SUM(oi.discount_amount) AS total_discounts, SUM(oi.quantity * oi.unit_price - oi.discount_amount) AS net_revenue, AVG(oi.quantity * oi.unit_price) AS avg_order_value, SUM(oi.quantity * p.cost_price) AS total_cost, SUM(oi.quantity * oi.unit_price - oi.discount_amount) - SUM(oi.quantity * p.cost_price) AS gross_profit FROM ecommerce_prod.order_items oi JOIN ecommerce_prod.orders o ON oi.order_id = o.order_id JOIN ecommerce_prod.products p ON oi.product_id = p.product_id JOIN ecommerce_prod.customers c ON o.customer_id = c.customer_id WHERE o.order_date >= '2024-01-01' AND o.status NOT IN ('cancelled', 'refunded') GROUP BY p.category, p.subcategory, c.region, c.country, EXTRACT(YEAR FROM o.order_date), EXTRACT(QUARTER FROM o.order_date) HAVING SUM(oi.quantity * oi.unit_price) > 1000 ORDER BY net_revenue DESC`,
                dialect: 'postgres'
            },
            cte: {
                sql: `-- Customer lifetime value analysis with recency, frequency, monetary segmentation\nWITH customer_orders AS (SELECT c.customer_id, c.email, c.first_name, c.last_name, c.signup_date, COUNT(o.order_id) AS total_orders, SUM(o.total_amount) AS total_spent, AVG(o.total_amount) AS avg_order_value, MIN(o.order_date) AS first_order, MAX(o.order_date) AS last_order, EXTRACT(DAY FROM NOW() - MAX(o.order_date)) AS days_since_last_order FROM ecommerce_prod.customers c LEFT JOIN ecommerce_prod.orders o ON c.customer_id = o.customer_id AND o.status = 'delivered' GROUP BY c.customer_id, c.email, c.first_name, c.last_name, c.signup_date), rfm_scores AS (SELECT customer_id, email, first_name, last_name, total_orders, total_spent, avg_order_value, days_since_last_order, NTILE(5) OVER (ORDER BY days_since_last_order DESC) AS recency_score, NTILE(5) OVER (ORDER BY total_orders ASC) AS frequency_score, NTILE(5) OVER (ORDER BY total_spent ASC) AS monetary_score FROM customer_orders WHERE total_orders > 0), clv_segments AS (SELECT *, recency_score + frequency_score + monetary_score AS rfm_total, CASE WHEN recency_score >= 4 AND frequency_score >= 4 AND monetary_score >= 4 THEN 'Champion' WHEN recency_score >= 3 AND frequency_score >= 3 THEN 'Loyal' WHEN recency_score >= 4 AND frequency_score <= 2 THEN 'New Customer' WHEN recency_score <= 2 AND frequency_score >= 3 THEN 'At Risk' WHEN recency_score <= 2 AND frequency_score <= 2 THEN 'Hibernating' ELSE 'Potential Loyalist' END AS segment FROM rfm_scores) SELECT segment, COUNT(*) AS customer_count, ROUND(AVG(total_spent), 2) AS avg_lifetime_value, ROUND(AVG(avg_order_value), 2) AS avg_order_value, ROUND(AVG(total_orders), 1) AS avg_orders, ROUND(AVG(days_since_last_order), 0) AS avg_days_inactive FROM clv_segments GROUP BY segment ORDER BY avg_lifetime_value DESC`,
                dialect: 'postgres'
            },
            window: {
                sql: `-- Product sales ranking with running totals, previous period comparison, and percentile positioning\nSELECT p.product_id, p.product_name, p.category, p.brand, oi.sale_month, oi.monthly_revenue, oi.monthly_units, ROW_NUMBER() OVER (PARTITION BY oi.sale_month ORDER BY oi.monthly_revenue DESC) AS revenue_rank, RANK() OVER (PARTITION BY p.category, oi.sale_month ORDER BY oi.monthly_revenue DESC) AS category_rank, LAG(oi.monthly_revenue, 1) OVER (PARTITION BY p.product_id ORDER BY oi.sale_month) AS prev_month_revenue, oi.monthly_revenue - LAG(oi.monthly_revenue, 1) OVER (PARTITION BY p.product_id ORDER BY oi.sale_month) AS revenue_change, SUM(oi.monthly_revenue) OVER (PARTITION BY p.product_id ORDER BY oi.sale_month ROWS UNBOUNDED PRECEDING) AS cumulative_revenue, PERCENT_RANK() OVER (PARTITION BY oi.sale_month ORDER BY oi.monthly_revenue) AS revenue_percentile, FIRST_VALUE(p.product_name) OVER (PARTITION BY p.category, oi.sale_month ORDER BY oi.monthly_revenue DESC) AS category_leader FROM ecommerce_prod.products p JOIN (SELECT product_id, DATE_TRUNC('month', order_date) AS sale_month, SUM(quantity * unit_price) AS monthly_revenue, SUM(quantity) AS monthly_units FROM ecommerce_prod.order_items oi JOIN ecommerce_prod.orders o ON oi.order_id = o.order_id WHERE o.status = 'delivered' GROUP BY product_id, DATE_TRUNC('month', order_date)) oi ON p.product_id = oi.product_id WHERE oi.sale_month >= '2025-01-01' ORDER BY oi.sale_month DESC, revenue_rank ASC`,
                dialect: 'postgres'
            },
            subquery: {
                sql: `-- High-value customer identification: customers whose average order exceeds their region's average\nSELECT c.customer_id, c.first_name, c.last_name, c.email, c.phone_number, c.region, c.city, c.loyalty_tier, c.signup_date, (SELECT COUNT(*) FROM ecommerce_prod.orders o2 WHERE o2.customer_id = c.customer_id AND o2.status = 'delivered') AS completed_orders, (SELECT COALESCE(AVG(o3.total_amount), 0) FROM ecommerce_prod.orders o3 WHERE o3.customer_id = c.customer_id AND o3.status = 'delivered') AS avg_order_value, (SELECT COALESCE(SUM(o4.total_amount), 0) FROM ecommerce_prod.orders o4 WHERE o4.customer_id = c.customer_id AND o4.status = 'delivered') AS total_lifetime_spend, (SELECT MAX(o5.order_date) FROM ecommerce_prod.orders o5 WHERE o5.customer_id = c.customer_id) AS last_order_date FROM ecommerce_prod.customers c WHERE (SELECT COALESCE(AVG(o.total_amount), 0) FROM ecommerce_prod.orders o WHERE o.customer_id = c.customer_id AND o.status = 'delivered') > (SELECT AVG(regional_avg) FROM (SELECT c2.region, AVG(o2.total_amount) AS regional_avg FROM ecommerce_prod.customers c2 JOIN ecommerce_prod.orders o2 ON c2.customer_id = o2.customer_id WHERE o2.status = 'delivered' GROUP BY c2.region) ra WHERE ra.region = c.region) AND c.is_active = true ORDER BY total_lifetime_spend DESC LIMIT 200`,
                dialect: 'postgres'
            },
            union: {
                sql: `-- Multi-channel order consolidation: unify online, in-store, and wholesale orders into single view\nSELECT 'online' AS channel, o.order_id, o.order_date, o.customer_id, c.email, c.first_name, c.last_name, o.total_amount, o.discount_applied, o.shipping_address, o.shipping_city, o.shipping_state, o.payment_method, o.status, NULL AS store_location, NULL AS sales_rep_id FROM ecommerce_prod.orders o JOIN ecommerce_prod.customers c ON o.customer_id = c.customer_id WHERE o.order_date >= '2025-01-01' UNION ALL SELECT 'in_store' AS channel, pos.transaction_id AS order_id, pos.transaction_date AS order_date, pos.customer_id, c.email, c.first_name, c.last_name, pos.total_amount, pos.discount_applied, NULL AS shipping_address, NULL AS shipping_city, NULL AS shipping_state, pos.payment_method, 'completed' AS status, pos.store_location, pos.cashier_id AS sales_rep_id FROM ecommerce_prod.pos_transactions pos LEFT JOIN ecommerce_prod.customers c ON pos.customer_id = c.customer_id WHERE pos.transaction_date >= '2025-01-01' UNION ALL SELECT 'wholesale' AS channel, wo.order_id, wo.order_date, wo.account_id AS customer_id, ba.contact_email AS email, ba.company_name AS first_name, NULL AS last_name, wo.total_amount, wo.volume_discount AS discount_applied, wo.delivery_address AS shipping_address, wo.delivery_city AS shipping_city, wo.delivery_state AS shipping_state, wo.payment_terms AS payment_method, wo.status, NULL AS store_location, wo.account_manager_id AS sales_rep_id FROM ecommerce_prod.wholesale_orders wo JOIN ecommerce_prod.business_accounts ba ON wo.account_id = ba.account_id WHERE wo.order_date >= '2025-01-01' ORDER BY order_date DESC`,
                dialect: 'postgres'
            },
            analytics: {
                sql: `-- Warehouse capacity and fulfillment metrics: multi-CTE analysis of operational efficiency\nWITH daily_volume AS (SELECT w.warehouse_id, w.warehouse_name, w.region, w.max_capacity, DATE(s.shipped_at) AS ship_date, COUNT(s.shipment_id) AS shipments_processed, SUM(s.package_weight_kg) AS total_weight_kg, AVG(EXTRACT(EPOCH FROM (s.shipped_at - s.created_at)) / 3600) AS avg_processing_hours FROM operations_prod.warehouses w JOIN operations_prod.shipments s ON w.warehouse_id = s.warehouse_id WHERE s.shipped_at >= NOW() - INTERVAL '90 days' GROUP BY w.warehouse_id, w.warehouse_name, w.region, w.max_capacity, DATE(s.shipped_at)), capacity_utilization AS (SELECT warehouse_id, warehouse_name, region, max_capacity, AVG(shipments_processed) AS avg_daily_shipments, MAX(shipments_processed) AS peak_daily_shipments, AVG(shipments_processed)::FLOAT / max_capacity AS avg_utilization, MAX(shipments_processed)::FLOAT / max_capacity AS peak_utilization, AVG(avg_processing_hours) AS avg_fulfillment_hours, STDDEV(shipments_processed) AS volume_stddev FROM daily_volume GROUP BY warehouse_id, warehouse_name, region, max_capacity), return_rates AS (SELECT s.warehouse_id, COUNT(CASE WHEN r.return_id IS NOT NULL THEN 1 END)::FLOAT / NULLIF(COUNT(s.shipment_id), 0) AS return_rate FROM operations_prod.shipments s LEFT JOIN operations_prod.returns r ON s.shipment_id = r.shipment_id AND r.reason != 'buyer_remorse' WHERE s.shipped_at >= NOW() - INTERVAL '90 days' GROUP BY s.warehouse_id) SELECT cu.warehouse_id, cu.warehouse_name, cu.region, cu.max_capacity, cu.avg_daily_shipments, cu.peak_daily_shipments, ROUND(cu.avg_utilization * 100, 1) AS avg_utilization_pct, ROUND(cu.peak_utilization * 100, 1) AS peak_utilization_pct, ROUND(cu.avg_fulfillment_hours, 2) AS avg_fulfillment_hours, ROUND(rr.return_rate * 100, 2) AS return_rate_pct, CASE WHEN cu.avg_utilization > 0.85 THEN 'Over Capacity' WHEN cu.avg_utilization > 0.65 THEN 'Optimal' WHEN cu.avg_utilization > 0.40 THEN 'Underutilized' ELSE 'Critical Low' END AS capacity_status FROM capacity_utilization cu LEFT JOIN return_rates rr ON cu.warehouse_id = rr.warehouse_id ORDER BY cu.avg_utilization DESC`,
                dialect: 'postgres'
            },
            insert: {
                sql: `-- Archive completed orders older than 2 years to cold storage table\nINSERT INTO archive_prod.orders_cold_storage (order_id, customer_id, customer_email, order_date, status, total_amount, discount_applied, tax_amount, shipping_cost, shipping_address, shipping_city, shipping_state, shipping_zip, shipping_country, payment_method, payment_ref, items_count, archived_at, archive_reason) SELECT o.order_id, o.customer_id, c.email AS customer_email, o.order_date, o.status, o.total_amount, o.discount_applied, o.tax_amount, o.shipping_cost, o.shipping_address, o.shipping_city, o.shipping_state, o.shipping_zip, o.shipping_country, o.payment_method, p.transaction_ref AS payment_ref, (SELECT COUNT(*) FROM ecommerce_prod.order_items oi WHERE oi.order_id = o.order_id) AS items_count, NOW() AS archived_at, 'retention_policy_2yr' AS archive_reason FROM ecommerce_prod.orders o JOIN ecommerce_prod.customers c ON o.customer_id = c.customer_id LEFT JOIN finance_prod.payments p ON o.order_id = p.order_id AND p.status = 'completed' WHERE o.order_date < NOW() - INTERVAL '2 years' AND o.status IN ('delivered', 'cancelled', 'refunded') AND o.order_id NOT IN (SELECT order_id FROM archive_prod.orders_cold_storage)`,
                dialect: 'postgres'
            },
            update: {
                sql: `-- Automatic loyalty tier upgrade: promote customers based on trailing 12-month spending\nUPDATE ecommerce_prod.customers c SET loyalty_tier = CASE WHEN s.total_spent >= 5000 THEN 'Platinum' WHEN s.total_spent >= 2000 THEN 'Gold' WHEN s.total_spent >= 500 THEN 'Silver' ELSE 'Bronze' END, loyalty_tier_updated_at = NOW(), loyalty_points_balance = c.loyalty_points_balance + CASE WHEN s.total_spent >= 5000 AND c.loyalty_tier != 'Platinum' THEN 1000 WHEN s.total_spent >= 2000 AND c.loyalty_tier NOT IN ('Platinum', 'Gold') THEN 500 WHEN s.total_spent >= 500 AND c.loyalty_tier NOT IN ('Platinum', 'Gold', 'Silver') THEN 200 ELSE 0 END FROM (SELECT o.customer_id, SUM(o.total_amount) AS total_spent, COUNT(o.order_id) AS order_count, MAX(o.order_date) AS last_order_date FROM ecommerce_prod.orders o WHERE o.order_date >= NOW() - INTERVAL '12 months' AND o.status = 'delivered' GROUP BY o.customer_id) s WHERE c.customer_id = s.customer_id AND c.is_active = true AND (c.loyalty_tier IS DISTINCT FROM CASE WHEN s.total_spent >= 5000 THEN 'Platinum' WHEN s.total_spent >= 2000 THEN 'Gold' WHEN s.total_spent >= 500 THEN 'Silver' ELSE 'Bronze' END)`,
                dialect: 'postgres'
            },
            spark: {
                sql: `-- Event stream processing: explode nested user activity events for behavioral analysis\nSELECT ua.user_id, ua.session_id, ua.device_type, ua.ip_address, ua.country, ua.city, evt.event_type, evt.event_timestamp, evt.page_url, evt.element_id, evt.event_value, prop.key AS property_name, prop.value AS property_value, ua.user_agent, ua.referrer_url, DATEDIFF(evt.event_timestamp, ua.session_start) AS seconds_into_session FROM analytics_prod.user_activity ua LATERAL VIEW EXPLODE(ua.events) e AS evt LATERAL VIEW EXPLODE(evt.properties) p AS prop WHERE ua.event_date = '2025-06-15' AND ua.country IN ('US', 'GB', 'JP', 'DE') AND evt.event_type IN ('page_view', 'add_to_cart', 'purchase', 'search') AND ua.user_id IS NOT NULL`,
                dialect: 'spark'
            },
            bigquery: {
                sql: `-- Customer behavior analytics: unnest repeated fields for purchase pattern analysis\nSELECT c.customer_id, c.email, c.full_name, c.region, o.order_id, o.order_date, o.total_amount, item.product_id, item.product_name, item.quantity, item.unit_price, item.discount_pct, tag.value AS product_tag, o.shipping_address.city AS shipping_city, o.shipping_address.state AS shipping_state, o.shipping_address.zip_code AS shipping_zip FROM \\\`analytics-prod-2024.ecommerce_warehouse.orders\\\` o JOIN \\\`analytics-prod-2024.ecommerce_warehouse.customers\\\` c ON o.customer_id = c.customer_id, UNNEST(o.line_items) AS item, UNNEST(item.tags) AS tag WHERE o.order_date >= '2025-01-01' AND o.status = 'delivered' AND c.region IN ('US-EAST', 'US-WEST', 'EU-WEST') ORDER BY o.order_date DESC, o.total_amount DESC LIMIT 10000`,
                dialect: 'bigquery'
            },
            snowflake: {
                sql: `-- Order metadata JSON processing: flatten semi-structured order attributes and custom fields\nSELECT o.order_id, o.customer_id, o.order_date, o.total_amount, f.value:attribute_name::STRING AS attribute_name, f.value:attribute_value::STRING AS attribute_value, f.value:attribute_type::STRING AS attribute_type, o.metadata:source_channel::STRING AS source_channel, o.metadata:campaign_id::STRING AS campaign_id, o.metadata:device_info:browser::STRING AS browser, o.metadata:device_info:os::STRING AS operating_system, o.metadata:geo:city::STRING AS geo_city, o.metadata:geo:country::STRING AS geo_country, o.metadata:payment:processor::STRING AS payment_processor, o.metadata:payment:card_brand::STRING AS card_brand FROM ecommerce_prod.orders o, LATERAL FLATTEN(input => o.custom_attributes) f WHERE o.order_date >= DATEADD('day', -30, CURRENT_DATE()) AND o.metadata:source_channel::STRING IN ('web', 'mobile_app', 'partner_api') AND o.total_amount > 25.00 ORDER BY o.order_date DESC`,
                dialect: 'snowflake'
            },
            redshift: {
                sql: `-- Customer behavior data warehouse: optimized fact table query with distribution and sort keys\nSELECT c.customer_id, c.email, c.first_name, c.last_name, c.signup_date, c.region, c.acquisition_source, f.order_id, f.order_date, f.product_id, p.product_name, p.category, p.brand, f.quantity, f.unit_price, f.discount_amount, f.net_revenue, f.order_date - c.signup_date AS days_since_signup, SUM(f.net_revenue) OVER (PARTITION BY c.customer_id ORDER BY f.order_date ROWS UNBOUNDED PRECEDING) AS cumulative_revenue FROM analytics_prod.dim_customers c DISTKEY(customer_id) SORTKEY(region, signup_date) JOIN analytics_prod.fact_order_items f ON c.customer_id = f.customer_id JOIN analytics_prod.dim_products p DISTKEY(product_id) SORTKEY(category) ON f.product_id = p.product_id WHERE c.region IN ('US-EAST', 'US-WEST', 'EU-WEST', 'APAC') AND f.order_date >= DATEADD(month, -6, GETDATE()) AND f.net_revenue > 0 ORDER BY c.customer_id, f.order_date`,
                dialect: 'redshift'
            },
            mysql: {
                sql: `-- Product catalog management: inventory levels with supplier and pricing details\nSELECT \\\`p\\\`.\\\`product_id\\\`, \\\`p\\\`.\\\`sku\\\`, \\\`p\\\`.\\\`product_name\\\`, \\\`p\\\`.\\\`description\\\`, \\\`c\\\`.\\\`category_name\\\`, \\\`b\\\`.\\\`brand_name\\\`, \\\`p\\\`.\\\`base_price\\\`, \\\`p\\\`.\\\`sale_price\\\`, \\\`i\\\`.\\\`warehouse_id\\\`, \\\`i\\\`.\\\`quantity_on_hand\\\`, \\\`i\\\`.\\\`reserved_quantity\\\`, \\\`i\\\`.\\\`quantity_on_hand\\\` - \\\`i\\\`.\\\`reserved_quantity\\\` AS \\\`available_stock\\\`, \\\`s\\\`.\\\`supplier_name\\\`, \\\`s\\\`.\\\`contact_email\\\`, \\\`s\\\`.\\\`lead_time_days\\\`, \\\`p\\\`.\\\`is_active\\\`, \\\`p\\\`.\\\`created_at\\\`, \\\`p\\\`.\\\`updated_at\\\` FROM \\\`ecommerce_prod\\\`.\\\`products\\\` \\\`p\\\` INNER JOIN \\\`ecommerce_prod\\\`.\\\`categories\\\` \\\`c\\\` ON \\\`p\\\`.\\\`category_id\\\` = \\\`c\\\`.\\\`category_id\\\` INNER JOIN \\\`ecommerce_prod\\\`.\\\`brands\\\` \\\`b\\\` ON \\\`p\\\`.\\\`brand_id\\\` = \\\`b\\\`.\\\`brand_id\\\` LEFT JOIN \\\`ecommerce_prod\\\`.\\\`inventory\\\` \\\`i\\\` ON \\\`p\\\`.\\\`product_id\\\` = \\\`i\\\`.\\\`product_id\\\` LEFT JOIN \\\`ecommerce_prod\\\`.\\\`suppliers\\\` \\\`s\\\` ON \\\`p\\\`.\\\`supplier_id\\\` = \\\`s\\\`.\\\`supplier_id\\\` WHERE \\\`p\\\`.\\\`is_active\\\` = 1 AND (\\\`i\\\`.\\\`quantity_on_hand\\\` - \\\`i\\\`.\\\`reserved_quantity\\\`) < \\\`p\\\`.\\\`reorder_threshold\\\` ORDER BY \\\`available_stock\\\` ASC LIMIT 100`,
                dialect: 'mysql'
            },
            hive: {
                sql: `-- App usage events ETL: partition by event date and distribute by user for balanced processing\nINSERT OVERWRITE TABLE analytics_prod.user_events_daily PARTITION (event_date = '2025-06-15', region) SELECT ue.user_id, ue.session_id, ue.event_type, ue.event_timestamp, ue.page_url, ue.element_id, ue.device_type, ue.os_version, ue.app_version, ue.ip_address, ue.city, ue.country, ud.signup_date, ud.account_type, ud.subscription_plan, COALESCE(ud.preferred_language, 'en') AS preferred_language, ue.event_duration_ms, ue.is_conversion_event, ue.region FROM analytics_prod.raw_user_events ue LEFT JOIN analytics_prod.user_dimensions ud ON ue.user_id = ud.user_id WHERE ue.event_date = '2025-06-15' AND ue.event_type IS NOT NULL AND ue.user_id IS NOT NULL DISTRIBUTE BY user_id SORT BY event_timestamp ASC`,
                dialect: 'hive'
            },
            oracle: {
                sql: `-- Top revenue customers report: ranked customer list with spending and account details\nSELECT * FROM (SELECT c.customer_id, c.first_name || ' ' || c.last_name AS full_name, c.email, c.phone_number, c.city, c.country, c.account_type, c.signup_date, NVL(o.total_orders, 0) AS total_orders, NVL(o.total_spent, 0) AS total_spent, NVL(o.avg_order_value, 0) AS avg_order_value, NVL(o.last_order_date, c.signup_date) AS last_activity_date, RANK() OVER (PARTITION BY c.country ORDER BY NVL(o.total_spent, 0) DESC) AS country_rank, ROUND(MONTHS_BETWEEN(SYSDATE, c.signup_date), 1) AS account_age_months, CASE WHEN o.total_spent >= 10000 THEN 'Enterprise' WHEN o.total_spent >= 3000 THEN 'Premium' WHEN o.total_spent >= 500 THEN 'Standard' ELSE 'Basic' END AS customer_tier FROM ecommerce_prod.customers c LEFT JOIN (SELECT customer_id, COUNT(order_id) AS total_orders, SUM(total_amount) AS total_spent, AVG(total_amount) AS avg_order_value, MAX(order_date) AS last_order_date FROM ecommerce_prod.orders WHERE status = 'delivered' GROUP BY customer_id) o ON c.customer_id = o.customer_id WHERE c.is_active = 1 ORDER BY total_spent DESC) WHERE ROWNUM <= 500`,
                dialect: 'oracle'
            },
            tsql: {
                sql: `-- Customer purchase pattern analysis: use CROSS APPLY for latest orders and OUTER APPLY for reviews\nSELECT TOP 1000 c.customer_id, c.first_name, c.last_name, c.email, c.phone_number, c.city, c.state, c.loyalty_tier, latest_orders.order_id, latest_orders.order_date, latest_orders.total_amount, latest_orders.status, latest_review.review_id, latest_review.product_id, latest_review.rating, latest_review.review_text, latest_review.review_date, DATEDIFF(DAY, c.signup_date, GETDATE()) AS account_age_days, DATEDIFF(DAY, latest_orders.order_date, GETDATE()) AS days_since_last_order FROM ecommerce_prod.dbo.customers c CROSS APPLY (SELECT TOP 3 o.order_id, o.order_date, o.total_amount, o.status FROM ecommerce_prod.dbo.orders o WHERE o.customer_id = c.customer_id ORDER BY o.order_date DESC) latest_orders OUTER APPLY (SELECT TOP 1 r.review_id, r.product_id, r.rating, r.review_text, r.review_date FROM ecommerce_prod.dbo.reviews r WHERE r.customer_id = c.customer_id ORDER BY r.review_date DESC) latest_review WHERE c.is_active = 1 AND c.signup_date >= '2023-01-01' ORDER BY latest_orders.total_amount DESC`,
                dialect: 'tsql'
            },
            delete_stmt: {
                sql: `-- Purge deactivated accounts after retention period: remove customers deactivated for 3+ years\nDELETE FROM ecommerce_prod.customers WHERE customer_id IN (SELECT c.customer_id FROM ecommerce_prod.customers c LEFT JOIN ecommerce_prod.orders o ON c.customer_id = o.customer_id AND o.order_date >= NOW() - INTERVAL '3 years' WHERE c.is_active = false AND c.deactivated_at < NOW() - INTERVAL '3 years' AND c.deactivated_at IS NOT NULL AND o.order_id IS NULL AND c.customer_id NOT IN (SELECT DISTINCT customer_id FROM finance_prod.pending_refunds) AND c.customer_id NOT IN (SELECT DISTINCT customer_id FROM legal_prod.active_disputes))`,
                dialect: 'postgres'
            },
            merge: {
                sql: `-- Customer address data reconciliation: merge updated addresses from CRM feed into master table\nMERGE INTO ecommerce_prod.dbo.customer_addresses AS target USING crm_staging.dbo.address_updates AS source ON target.customer_id = source.customer_id AND target.address_type = source.address_type WHEN MATCHED AND (target.street_address != source.street_address OR target.city != source.city OR target.state != source.state OR target.zip_code != source.zip_code OR target.country != source.country) THEN UPDATE SET target.street_address = source.street_address, target.city = source.city, target.state = source.state, target.zip_code = source.zip_code, target.country = source.country, target.phone_number = source.phone_number, target.updated_at = GETDATE(), target.update_source = 'crm_sync' WHEN NOT MATCHED BY TARGET THEN INSERT (customer_id, address_type, street_address, city, state, zip_code, country, phone_number, is_primary, created_at, update_source) VALUES (source.customer_id, source.address_type, source.street_address, source.city, source.state, source.zip_code, source.country, source.phone_number, 0, GETDATE(), 'crm_sync') WHEN NOT MATCHED BY SOURCE AND target.update_source = 'crm_sync' AND target.updated_at < DATEADD(YEAR, -1, GETDATE()) THEN DELETE;`,
                dialect: 'tsql'
            },
            truncate: {
                sql: `-- Clear and reload billing staging tables: full refresh of daily billing aggregation\nTRUNCATE TABLE finance_prod.billing_daily_staging; INSERT INTO finance_prod.billing_daily_staging (billing_date, customer_id, customer_email, subscription_plan, billing_cycle, base_amount, tax_amount, discount_amount, total_amount, currency, payment_method, payment_status, invoice_number, processed_at) SELECT DATE(p.payment_date) AS billing_date, c.customer_id, c.email AS customer_email, s.plan_name AS subscription_plan, s.billing_cycle, p.base_amount, p.tax_amount, p.discount_amount, p.total_amount, p.currency, p.payment_method, p.status AS payment_status, p.invoice_number, NOW() AS processed_at FROM finance_prod.payments p JOIN ecommerce_prod.customers c ON p.customer_id = c.customer_id JOIN ecommerce_prod.subscriptions s ON c.customer_id = s.customer_id AND s.is_active = true WHERE p.payment_date >= CURRENT_DATE - INTERVAL '1 day' AND p.payment_date < CURRENT_DATE AND p.status IN ('completed', 'pending', 'failed') ORDER BY p.payment_date, c.customer_id`,
                dialect: 'postgres'
            },
            create_index: {
                sql: `-- Performance indexes on order and customer tables for common query patterns\nCREATE INDEX CONCURRENTLY IF NOT EXISTS idx_orders_customer_date ON ecommerce_prod.orders (customer_id, order_date DESC) INCLUDE (total_amount, status); CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_orders_status_date ON ecommerce_prod.orders (status, order_date DESC) WHERE status IN ('pending', 'processing', 'shipped'); CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_customers_email ON ecommerce_prod.customers (email) WHERE is_active = true; CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_customers_region_tier ON ecommerce_prod.customers (region, loyalty_tier) INCLUDE (customer_id, email, first_name, last_name); CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_order_items_product ON ecommerce_prod.order_items (product_id, order_id) INCLUDE (quantity, unit_price); CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_payments_order_status ON finance_prod.payments (order_id, status) INCLUDE (amount, payment_method, transaction_ref)`,
                dialect: 'postgres'
            },
            alter_table: {
                sql: `-- Add new columns for subscription features and customer preferences\nALTER TABLE ecommerce_prod.customers ADD COLUMN subscription_tier VARCHAR(20) DEFAULT 'free', ADD COLUMN subscription_started_at TIMESTAMP, ADD COLUMN subscription_expires_at TIMESTAMP, ADD COLUMN auto_renew BOOLEAN DEFAULT false, ADD COLUMN preferred_payment_method VARCHAR(50), ADD COLUMN communication_preferences JSONB DEFAULT '{"email": true, "sms": false, "push": true}'::jsonb, ADD COLUMN last_login_at TIMESTAMP, ADD COLUMN login_count INTEGER DEFAULT 0; ALTER TABLE ecommerce_prod.orders ADD COLUMN subscription_order BOOLEAN DEFAULT false, ADD COLUMN recurring_schedule VARCHAR(20), ADD COLUMN gift_recipient_email VARCHAR(255), ADD COLUMN gift_message TEXT, ADD COLUMN estimated_delivery_date DATE; COMMENT ON COLUMN ecommerce_prod.customers.subscription_tier IS 'Customer subscription level: free, basic, premium, enterprise'; COMMENT ON COLUMN ecommerce_prod.orders.recurring_schedule IS 'Recurrence pattern: weekly, biweekly, monthly, quarterly'`,
                dialect: 'postgres'
            },
            exists_query: {
                sql: `-- Loyalty rewards eligibility: find active customers who qualify but have not yet enrolled\nSELECT c.customer_id, c.first_name, c.last_name, c.email, c.phone_number, c.signup_date, c.loyalty_tier, c.total_lifetime_spend FROM ecommerce_prod.customers c WHERE c.is_active = true AND c.total_lifetime_spend >= 250.00 AND EXISTS (SELECT 1 FROM ecommerce_prod.orders o WHERE o.customer_id = c.customer_id AND o.status = 'delivered' AND o.order_date >= NOW() - INTERVAL '6 months') AND NOT EXISTS (SELECT 1 FROM marketing_prod.loyalty_enrollments le WHERE le.customer_id = c.customer_id AND le.program_id = 'REWARDS_2025' AND le.status = 'active') AND NOT EXISTS (SELECT 1 FROM ecommerce_prod.customer_flags cf WHERE cf.customer_id = c.customer_id AND cf.flag_type IN ('fraud_suspect', 'payment_delinquent', 'do_not_contact')) ORDER BY c.total_lifetime_spend DESC`,
                dialect: 'postgres'
            },
            set_operations: {
                sql: `-- Premium customer segmentation: identify high-value customers across multiple criteria\nSELECT customer_id, email, first_name, last_name, 'high_spender' AS segment FROM ecommerce_prod.customers WHERE customer_id IN (SELECT customer_id FROM ecommerce_prod.orders WHERE status = 'delivered' AND order_date >= NOW() - INTERVAL '12 months' GROUP BY customer_id HAVING SUM(total_amount) >= 2000) INTERSECT SELECT customer_id, email, first_name, last_name, 'high_spender' AS segment FROM ecommerce_prod.customers WHERE customer_id IN (SELECT customer_id FROM ecommerce_prod.orders WHERE status = 'delivered' AND order_date >= NOW() - INTERVAL '12 months' GROUP BY customer_id HAVING COUNT(order_id) >= 10) EXCEPT SELECT customer_id, email, first_name, last_name, 'high_spender' AS segment FROM ecommerce_prod.customers WHERE customer_id IN (SELECT DISTINCT customer_id FROM finance_prod.payment_reversals WHERE reversal_type = 'chargeback' AND created_at >= NOW() - INTERVAL '12 months') ORDER BY last_name, first_name`,
                dialect: 'postgres'
            },
            recursive_cte: {
                sql: `-- Product category hierarchy traversal: build full category path from leaf to root\nWITH RECURSIVE category_tree AS (SELECT category_id, category_name, parent_category_id, category_name::TEXT AS full_path, 1 AS depth, category_id AS root_id FROM ecommerce_prod.product_categories WHERE parent_category_id IS NULL UNION ALL SELECT c.category_id, c.category_name, c.parent_category_id, ct.full_path || ' > ' || c.category_name, ct.depth + 1, ct.root_id FROM ecommerce_prod.product_categories c JOIN category_tree ct ON c.parent_category_id = ct.category_id WHERE ct.depth < 10) SELECT ct.category_id, ct.category_name, ct.full_path, ct.depth, ct.root_id, r.category_name AS root_name, COUNT(DISTINCT p.product_id) AS product_count, COALESCE(SUM(oi.quantity * oi.unit_price), 0) AS total_revenue FROM category_tree ct LEFT JOIN ecommerce_prod.product_categories r ON ct.root_id = r.category_id LEFT JOIN ecommerce_prod.products p ON p.category_id = ct.category_id LEFT JOIN ecommerce_prod.order_items oi ON p.product_id = oi.product_id GROUP BY ct.category_id, ct.category_name, ct.full_path, ct.depth, ct.root_id, r.category_name ORDER BY ct.full_path`,
                dialect: 'postgres'
            },
            case_expr: {
                sql: `-- Customer service tier routing: assign support priority and routing based on customer profile\nSELECT c.customer_id, c.first_name, c.last_name, c.email, c.phone_number, c.loyalty_tier, c.signup_date, CASE WHEN c.loyalty_tier = 'Platinum' AND c.total_lifetime_spend >= 10000 THEN 'P1 - Executive Support' WHEN c.loyalty_tier IN ('Platinum', 'Gold') THEN 'P2 - Priority Support' WHEN c.loyalty_tier = 'Silver' OR c.total_lifetime_spend >= 1000 THEN 'P3 - Standard Support' ELSE 'P4 - Self Service' END AS support_tier, CASE WHEN EXTRACT(HOUR FROM NOW()) BETWEEN 9 AND 17 THEN 'Business Hours' WHEN EXTRACT(HOUR FROM NOW()) BETWEEN 17 AND 22 THEN 'Evening Shift' ELSE 'After Hours' END AS current_shift, CASE WHEN c.region IN ('US-EAST', 'US-WEST') THEN 'New York Hub' WHEN c.region IN ('EU-WEST', 'EU-CENTRAL') THEN 'London Hub' WHEN c.region IN ('APAC-EAST', 'APAC-SOUTH') THEN 'Tokyo Hub' ELSE 'Global Overflow' END AS routing_center, CASE WHEN EXISTS (SELECT 1 FROM ecommerce_prod.open_tickets t WHERE t.customer_id = c.customer_id AND t.priority = 'critical') THEN 'Has Critical Ticket' WHEN EXISTS (SELECT 1 FROM ecommerce_prod.open_tickets t WHERE t.customer_id = c.customer_id) THEN 'Has Open Ticket' ELSE 'No Open Tickets' END AS ticket_status, CASE WHEN c.preferred_language IS NOT NULL THEN c.preferred_language WHEN c.country IN ('US', 'GB', 'AU') THEN 'en' WHEN c.country IN ('JP') THEN 'ja' WHEN c.country IN ('DE', 'AT', 'CH') THEN 'de' ELSE 'en' END AS service_language FROM ecommerce_prod.customers c WHERE c.is_active = true ORDER BY CASE WHEN c.loyalty_tier = 'Platinum' THEN 1 WHEN c.loyalty_tier = 'Gold' THEN 2 WHEN c.loyalty_tier = 'Silver' THEN 3 ELSE 4 END, c.total_lifetime_spend DESC`,
                dialect: 'postgres'
            },
            scalar_subquery: {
                sql: `-- Customer lifetime metrics: inline correlated subqueries for per-customer KPIs\nSELECT c.customer_id, c.first_name, c.last_name, c.email, c.region, c.signup_date, (SELECT COUNT(*) FROM ecommerce_prod.orders o WHERE o.customer_id = c.customer_id AND o.status = 'delivered') AS delivered_orders, (SELECT COALESCE(SUM(o.total_amount), 0) FROM ecommerce_prod.orders o WHERE o.customer_id = c.customer_id AND o.status = 'delivered') AS total_revenue, (SELECT COALESCE(AVG(o.total_amount), 0) FROM ecommerce_prod.orders o WHERE o.customer_id = c.customer_id AND o.status = 'delivered') AS avg_order_value, (SELECT MAX(o.order_date) FROM ecommerce_prod.orders o WHERE o.customer_id = c.customer_id) AS last_order_date, (SELECT COUNT(DISTINCT r.product_id) FROM ecommerce_prod.reviews r WHERE r.customer_id = c.customer_id) AS products_reviewed, (SELECT COALESCE(AVG(r.rating), 0) FROM ecommerce_prod.reviews r WHERE r.customer_id = c.customer_id) AS avg_rating_given, (SELECT COUNT(*) FROM ecommerce_prod.support_tickets st WHERE st.customer_id = c.customer_id AND st.created_at >= NOW() - INTERVAL '12 months') AS recent_support_tickets, (SELECT COALESCE(SUM(rp.points_earned - rp.points_redeemed), 0) FROM marketing_prod.reward_points rp WHERE rp.customer_id = c.customer_id) AS loyalty_points_balance FROM ecommerce_prod.customers c WHERE c.is_active = true AND c.signup_date >= '2022-01-01' ORDER BY total_revenue DESC LIMIT 1000`,
                dialect: 'postgres'
            },
            three_level_id: {
                sql: `-- Rewards program analytics: BigQuery 3-level identifiers for cross-dataset loyalty analysis\nSELECT c.customer_id, c.email, c.full_name, c.region, r.reward_id, r.program_name, r.points_earned, r.points_redeemed, r.points_balance, r.tier_status, r.tier_expiry_date, o.order_id, o.order_date, o.total_amount, p.product_name, p.category, oi.quantity, oi.unit_price, ROUND(r.points_earned / NULLIF(o.total_amount, 0), 2) AS points_per_dollar, DATE_DIFF(CURRENT_DATE(), DATE(r.enrollment_date), DAY) AS days_enrolled, DATE_DIFF(CURRENT_DATE(), DATE(r.last_activity_date), DAY) AS days_since_activity FROM \\\`analytics-prod-2024.ecommerce_warehouse.customers\\\` c JOIN \\\`analytics-prod-2024.ecommerce_warehouse.reward_members\\\` r ON c.customer_id = r.customer_id JOIN \\\`analytics-prod-2024.ecommerce_warehouse.orders\\\` o ON c.customer_id = o.customer_id JOIN \\\`analytics-prod-2024.ecommerce_warehouse.order_items\\\` oi ON o.order_id = oi.order_id JOIN \\\`analytics-prod-2024.ecommerce_warehouse.products\\\` p ON oi.product_id = p.product_id WHERE r.program_name = 'ShopRewards Plus' AND r.tier_status IN ('Gold', 'Platinum', 'Diamond') AND o.order_date >= '2025-01-01' AND c.region IN ('US-EAST', 'US-WEST', 'EU-WEST') ORDER BY r.points_balance DESC LIMIT 5000`,
                dialect: 'bigquery'
            },
            create_view: {
                sql: `-- Customer 360 degree profile view: unified customer view for analytics and support teams\nCREATE OR REPLACE VIEW analytics_prod.vw_customer_360 AS SELECT c.customer_id, c.first_name, c.last_name, c.email, c.phone_number, c.signup_date, c.region, c.city, c.country, c.loyalty_tier, c.is_active, COALESCE(os.total_orders, 0) AS total_orders, COALESCE(os.total_spent, 0) AS total_spent, COALESCE(os.avg_order_value, 0) AS avg_order_value, os.first_order_date, os.last_order_date, COALESCE(rs.review_count, 0) AS review_count, COALESCE(rs.avg_rating, 0) AS avg_rating_given, COALESCE(ts.open_tickets, 0) AS open_tickets, COALESCE(ts.total_tickets, 0) AS total_tickets, COALESCE(lp.points_balance, 0) AS loyalty_points, EXTRACT(DAY FROM NOW() - COALESCE(os.last_order_date, c.signup_date)) AS days_since_last_activity, CASE WHEN os.last_order_date >= NOW() - INTERVAL '30 days' THEN 'Active' WHEN os.last_order_date >= NOW() - INTERVAL '90 days' THEN 'Warm' WHEN os.last_order_date >= NOW() - INTERVAL '180 days' THEN 'Cooling' WHEN os.last_order_date IS NOT NULL THEN 'Churned' ELSE 'Never Purchased' END AS engagement_status FROM ecommerce_prod.customers c LEFT JOIN (SELECT customer_id, COUNT(*) AS total_orders, SUM(total_amount) AS total_spent, AVG(total_amount) AS avg_order_value, MIN(order_date) AS first_order_date, MAX(order_date) AS last_order_date FROM ecommerce_prod.orders WHERE status = 'delivered' GROUP BY customer_id) os ON c.customer_id = os.customer_id LEFT JOIN (SELECT customer_id, COUNT(*) AS review_count, AVG(rating) AS avg_rating FROM ecommerce_prod.reviews GROUP BY customer_id) rs ON c.customer_id = rs.customer_id LEFT JOIN (SELECT customer_id, COUNT(*) FILTER (WHERE status = 'open') AS open_tickets, COUNT(*) AS total_tickets FROM ecommerce_prod.support_tickets GROUP BY customer_id) ts ON c.customer_id = ts.customer_id LEFT JOIN (SELECT customer_id, SUM(points_earned - points_redeemed) AS points_balance FROM marketing_prod.reward_points GROUP BY customer_id) lp ON c.customer_id = lp.customer_id`,
                dialect: 'postgres'
            },
            upsert: {
                sql: `-- Product inventory upsert: update stock levels from warehouse feed or insert new products\nINSERT INTO ecommerce_prod.inventory (product_id, warehouse_id, sku, quantity_on_hand, reserved_quantity, reorder_point, reorder_quantity, unit_cost, last_restocked_at, updated_at) SELECT wf.product_id, wf.warehouse_id, wf.sku, wf.reported_quantity, 0, CASE WHEN p.category = 'Electronics' THEN 50 WHEN p.category = 'Clothing' THEN 100 ELSE 25 END, CASE WHEN p.category = 'Electronics' THEN 200 WHEN p.category = 'Clothing' THEN 500 ELSE 100 END, wf.unit_cost, NOW(), NOW() FROM operations_prod.warehouse_feed wf JOIN ecommerce_prod.products p ON wf.product_id = p.product_id WHERE wf.feed_date = CURRENT_DATE ON CONFLICT (product_id, warehouse_id) DO UPDATE SET quantity_on_hand = EXCLUDED.quantity_on_hand, unit_cost = EXCLUDED.unit_cost, last_restocked_at = CASE WHEN EXCLUDED.quantity_on_hand > ecommerce_prod.inventory.quantity_on_hand THEN NOW() ELSE ecommerce_prod.inventory.last_restocked_at END, updated_at = NOW()`,
                dialect: 'postgres'
            },
            values_clause: {
                sql: `-- Customer segment classification: map customers to named segments using VALUES as inline lookup\nSELECT c.customer_id, c.first_name, c.last_name, c.email, c.region, c.loyalty_tier, c.total_lifetime_spend, seg.segment_name, seg.discount_pct, seg.free_shipping, seg.priority_support FROM ecommerce_prod.customers c JOIN (VALUES ('Platinum', 'VIP Elite', 20, true, true), ('Gold', 'Premium Member', 15, true, true), ('Silver', 'Valued Customer', 10, true, false), ('Bronze', 'Standard Member', 5, false, false)) AS seg(tier, segment_name, discount_pct, free_shipping, priority_support) ON c.loyalty_tier = seg.tier WHERE c.is_active = true AND c.total_lifetime_spend > 0 ORDER BY c.total_lifetime_spend DESC`,
                dialect: 'postgres'
            },
            full_outer_join: {
                sql: `-- Order/payment reconciliation audit: detect mismatches between orders and payment records\nSELECT COALESCE(o.order_id, p.order_id) AS order_id, o.customer_id, c.email, c.first_name, c.last_name, o.order_date, o.total_amount AS order_amount, o.status AS order_status, p.payment_id, p.amount AS payment_amount, p.status AS payment_status, p.payment_method, p.transaction_ref, p.processed_at, CASE WHEN o.order_id IS NULL THEN 'Orphan Payment - No Matching Order' WHEN p.payment_id IS NULL THEN 'Unpaid Order - No Payment Record' WHEN ABS(o.total_amount - p.amount) > 0.01 THEN 'Amount Mismatch: ' || o.total_amount || ' vs ' || p.amount WHEN o.status = 'delivered' AND p.status != 'completed' THEN 'Status Mismatch: Order Delivered but Payment ' || p.status WHEN o.status = 'cancelled' AND p.status = 'completed' THEN 'Refund Needed: Order Cancelled but Payment Completed' ELSE 'Reconciled' END AS reconciliation_status, ABS(COALESCE(o.total_amount, 0) - COALESCE(p.amount, 0)) AS amount_discrepancy FROM ecommerce_prod.orders o FULL OUTER JOIN finance_prod.payments p ON o.order_id = p.order_id LEFT JOIN ecommerce_prod.customers c ON COALESCE(o.customer_id, p.customer_id) = c.customer_id WHERE (o.order_date >= NOW() - INTERVAL '30 days' OR p.processed_at >= NOW() - INTERVAL '30 days') AND (o.order_id IS NULL OR p.payment_id IS NULL OR ABS(o.total_amount - p.amount) > 0.01 OR (o.status = 'delivered' AND p.status != 'completed') OR (o.status = 'cancelled' AND p.status = 'completed')) ORDER BY amount_discrepancy DESC NULLS LAST`,
                dialect: 'postgres'
            }
        };

        function toggleExamples() {
            const grid = document.getElementById('examplesGrid');
            const toggle = document.getElementById('examplesToggle');
            const filters = document.getElementById('examplesFilters');
            grid.classList.toggle('collapsed');
            const isCollapsed = grid.classList.contains('collapsed');
            toggle.textContent = isCollapsed ? '▼ Show' : '▲ Hide';
            filters.style.display = isCollapsed ? 'none' : 'flex';
        }

        function loadExample(name) {
            const example = SQL_EXAMPLES[name];
            if (example) {
                document.getElementById('inputSql').value = example.sql;
                document.getElementById('dialectSelect').value = example.dialect;
                document.getElementById('inputSql').scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        }

        // ==========================================
        // TUTORIAL MODE - GUIDED WALKTHROUGH
        // ==========================================
        let tutorialStep = 0;
        const tutorialSteps = [
            {
                target: '#inputSql',
                title: '1. Paste Your SQL',
                content: 'Start by pasting your SQL query here. This is where you enter the code that contains sensitive table and column names you want to protect.',
                position: 'right'
            },
            {
                target: '#dialectSelect',
                title: '2. Select SQL Dialect',
                content: 'Choose your database dialect (PostgreSQL, Spark, BigQuery, etc.) for proper parsing. This ensures accurate SQL syntax handling.',
                position: 'bottom'
            },
            {
                target: '#anonymizeBtn',
                title: '3. Click Anonymize',
                content: 'Click this button to transform your SQL. All table names, column names, and schemas will be replaced with generic aliases (tbl_N, col_N).',
                position: 'bottom'
            },
            {
                target: '#outputSql',
                title: '4. Review Anonymized SQL',
                content: 'Your anonymized SQL appears here. This version is safe to share with AI assistants like ChatGPT or Claude. Copy it using the button above.',
                position: 'left'
            },
            {
                target: '#mappingsSection',
                title: '5. View Mapping Table',
                content: 'The mapping table shows which original names were replaced. Keep this reference to understand the AI\'s response. You can export it as JSON or CSV.',
                position: 'top'
            },
            {
                target: '#restoreBtn',
                title: '6. Restore Original Names',
                content: 'After getting AI suggestions, paste them back here and click Restore to convert anonymized names back to your original table/column names. Done!',
                position: 'bottom'
            }
        ];

        function startTutorial() {
            tutorialStep = 0;
            document.getElementById('tutorialOverlay').classList.add('active');
            showTutorialStep();
            localStorage.setItem('tutorialShown', 'true');
        }

        function showTutorialStep() {
            const step = tutorialSteps[tutorialStep];
            const tooltip = document.getElementById('tutorialTooltip');
            const target = document.querySelector(step.target);

            // Remove previous highlights
            document.querySelectorAll('.tutorial-highlight').forEach(el => el.classList.remove('tutorial-highlight'));

            if (target) {
                target.classList.add('tutorial-highlight');
                target.scrollIntoView({ behavior: 'smooth', block: 'center' });

                // Position tooltip
                const rect = target.getBoundingClientRect();
                tooltip.style.display = 'block';

                if (step.position === 'right') {
                    tooltip.style.left = (rect.right + 20) + 'px';
                    tooltip.style.top = rect.top + 'px';
                } else if (step.position === 'left') {
                    tooltip.style.left = (rect.left - 340) + 'px';
                    tooltip.style.top = rect.top + 'px';
                } else if (step.position === 'bottom') {
                    tooltip.style.left = rect.left + 'px';
                    tooltip.style.top = (rect.bottom + 20) + 'px';
                } else {
                    tooltip.style.left = rect.left + 'px';
                    tooltip.style.top = (rect.top - 150) + 'px';
                }
            }

            document.getElementById('stepIndicator').textContent = `Step ${tutorialStep + 1} of ${tutorialSteps.length}`;
            document.getElementById('tooltipTitle').textContent = step.title;
            document.getElementById('tooltipContent').textContent = step.content;

            // Update button text for last step
            const nextBtn = tooltip.querySelector('.btn-tutorial:last-child');
            nextBtn.textContent = tutorialStep === tutorialSteps.length - 1 ? 'Finish' : 'Next';
        }

        function nextTutorialStep() {
            tutorialStep++;
            if (tutorialStep >= tutorialSteps.length) {
                endTutorial();
            } else {
                showTutorialStep();
            }
        }

        function endTutorial() {
            document.getElementById('tutorialOverlay').classList.remove('active');
            document.getElementById('tutorialTooltip').style.display = 'none';
            document.querySelectorAll('.tutorial-highlight').forEach(el => el.classList.remove('tutorial-highlight'));
        }

        // Auto-show tutorial on first visit
        if (!localStorage.getItem('tutorialShown')) {
            setTimeout(() => {
                if (document.getElementById('statusDot').classList.contains('ready')) {
                    startTutorial();
                }
            }, 2000);
        }

        // ==========================================
        // DIFF PANEL - VISUAL HIGHLIGHTING
        // ==========================================
        function showDiffPanel(mappings) {
            const diffPanel = document.getElementById('diffPanel');
            const diffOriginal = document.getElementById('diffOriginal');
            const diffAnonymized = document.getElementById('diffAnonymized');

            diffOriginal.innerHTML = '';
            diffAnonymized.innerHTML = '';

            const sortedMappings = Object.entries(mappings).sort((a, b) => {
                const typeOrder = { 'tbl_': 0, 'sch_': 1, 'col_': 2, 'alias_': 3, 'cte_': 4 };
                const aType = Object.keys(typeOrder).find(t => a[1].startsWith(t)) || 'col_';
                const bType = Object.keys(typeOrder).find(t => b[1].startsWith(t)) || 'col_';
                return (typeOrder[aType] || 5) - (typeOrder[bType] || 5);
            });

            sortedMappings.forEach(([original, anonymized]) => {
                const itemClass = getItemClass(anonymized);
                diffOriginal.innerHTML += `<div class="diff-item ${itemClass}">${escapeHtml(original)}</div>`;
                diffAnonymized.innerHTML += `<div class="diff-item ${itemClass}">${escapeHtml(anonymized)} <span class="diff-arrow">←</span></div>`;
            });

            diffPanel.classList.add('show');
        }

        function getItemClass(anonymized) {
            if (anonymized.startsWith('tbl_')) return 'diff-item-table';
            if (anonymized.startsWith('sch_')) return 'diff-item-schema';
            if (anonymized.startsWith('col_')) return 'diff-item-column';
            if (anonymized.startsWith('alias_') || anonymized.startsWith('cte_')) return 'diff-item-alias';
            return 'diff-item-column';
        }

        function toggleDiffPanel() {
            document.getElementById('diffPanel').classList.toggle('show');
        }

        function escapeHtml(str) {
            const div = document.createElement('div');
            div.textContent = str;
            return div.innerHTML;
        }

        // ==========================================
        // EXAMPLE FILTERS AND SEARCH
        // ==========================================
        let currentCategory = 'all';
        let currentDifficulty = 'all';

        function filterExamples() {
            const searchTerm = document.getElementById('exampleSearch').value.toLowerCase();
            const cards = document.querySelectorAll('.example-card');

            cards.forEach(card => {
                const name = card.dataset.name || '';
                const category = card.dataset.category || '';
                const difficulty = card.dataset.difficulty || '';
                const title = card.querySelector('h4')?.textContent.toLowerCase() || '';
                const tags = card.querySelector('.tag')?.textContent.toLowerCase() || '';

                const matchesSearch = !searchTerm || title.includes(searchTerm) || tags.includes(searchTerm) || name.includes(searchTerm);
                const matchesCategory = currentCategory === 'all' || category === currentCategory ||
                    (currentCategory === 'query' && ['getting-started', 'query'].includes(category)) ||
                    (currentCategory === 'dialect' && ['spark', 'bigquery', 'snowflake', 'redshift', 'mysql', 'hive', 'oracle', 'tsql'].includes(name));
                const matchesDifficulty = currentDifficulty === 'all' || difficulty === currentDifficulty;

                if (matchesSearch && matchesCategory && matchesDifficulty) {
                    card.classList.remove('example-hidden');
                } else {
                    card.classList.add('example-hidden');
                }
            });
        }

        function filterByCategory(category) {
            currentCategory = category;
            document.querySelectorAll('.filter-btn[data-category]').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.category === category);
            });
            filterExamples();
        }

        function filterByDifficulty(difficulty) {
            currentDifficulty = difficulty;
            document.querySelectorAll('.filter-btn[data-difficulty]').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.difficulty === difficulty);
            });
            filterExamples();
        }

        // ==========================================
        // INFO PANEL TOGGLE
        // ==========================================
        function toggleInfoPanel() {
            const panel = document.getElementById('infoPanel');
            const toggle = panel.querySelector('.info-toggle');
            panel.classList.toggle('collapsed');
            toggle.textContent = panel.classList.contains('collapsed') ? '▼ Show' : '▲ Hide';
        }

        // ==========================================
        // KEYBOARD SHORTCUTS
        // ==========================================
        document.addEventListener('keydown', (e) => {
            // Ctrl+D to toggle diff panel
            if (e.ctrlKey && e.key === 'd') {
                e.preventDefault();
                toggleDiffPanel();
            }
            // Escape to close tutorial
            if (e.key === 'Escape') {
                endTutorial();
            }
        });

        init();
