# SUPPLY SARTHI
## Detailed Technical Architecture and Development Blueprint
### Parth's Responsibilities: Frontend, UI/UX, Database, Maps, Live Tracking and Platform Integration

---

# 1. PROJECT OVERVIEW

SUPPLY SARTHI is a Smart Warehouse and Inventory Management System designed to help warehouse owners and managers monitor, manage and coordinate their warehouse operations through a centralized digital platform.

The system will provide a unified interface for managing products, monitoring stock availability, identifying storage locations, recording stock movements, managing shipments, assigning vehicles and monitoring transportation.

The primary goal is to reduce manual work, improve inventory visibility, minimize operational errors, improve warehouse organization and provide managers with reliable information about their warehouse operations.

The application will be developed as a web-based platform with a responsive interface, a centralized relational database and real-time communication between connected users.

## 1.1 My Responsibilities

My development responsibilities are divided into the following major areas:

### A. Frontend Development
- Overall application interface.
- UI and UX design.
- Dashboard development.
- Navigation and application layout.
- Product and inventory interfaces.
- Warehouse and storage-location interfaces.
- Shipment and dispatch interfaces.
- Forms, tables, filters and search.
- Responsive design.
- Application language and localization.
- Frontend-backend integration.

### B. Backend and Database Development
- Database architecture.
- Database schema and relationships.
- Product data management.
- Warehouse and storage-location data.
- Stock and inventory records.
- Stock movement history.
- Vehicle and shipment records.
- Authentication and authorization.
- Data validation and integrity.
- Backend business operations.
- Database security and access control.

### C. Maps and Live Tracking
- Map integration.
- Warehouse location visualization.
- Vehicle location visualization.
- Shipment tracking.
- GPS/location data ingestion.
- Real-time location updates.
- Route visualization.
- Vehicle and shipment status synchronization.

### D. Application Integration
- Integration between frontend and database.
- Integration with computer vision outputs.
- Integration with expiry-management data.
- Realtime synchronization.
- Testing and deployment.
- Ensuring all application modules work together.

---

# 2. OVERALL SYSTEM ARCHITECTURE

SUPPLY SARTHI will follow a modular monolithic architecture.

A modular monolith means that the application will have clearly separated modules, each responsible for a particular functionality, while initially operating through one centralized application and backend infrastructure.

This approach is preferable to introducing multiple independent microservices at the beginning because it reduces infrastructure complexity, makes development easier and allows the application to grow without unnecessarily complicating the architecture.

## 2.1 Architectural Components

The system will consist of the following layers:

1. Presentation Layer: The user-facing React application.
2. Application Layer: Business operations, validation and application services.
3. Authentication Layer: User identity, roles and access permissions.
4. Data Layer: PostgreSQL database.
5. Realtime Layer: Live notifications and synchronized updates.
6. Integration Layer: Communication with external and internal subsystems.
7. Mapping Layer: Map rendering, location visualization and route services.

## 2.2 System Flow

A typical application interaction will follow this structure:

User → Frontend → Authentication and Permission Verification → Application Operation → Database → Realtime Notification → Updated Frontend.

External location data will follow:

Vehicle GPS / Driver Device → Location Ingestion Service → Validation → Database → Realtime Updates → Tracking Dashboard.

Computer vision data will follow:

Computer Vision System → Integration Endpoint → Event Validation → Approved Inventory Operation → Database → Updated Inventory Interface.

The computer vision implementation itself is outside my development responsibility. My responsibility is to ensure that the application can securely receive and process its output.

## 2.3 Architecture Diagram

The conceptual system architecture is:

```text
                    SUPPLY SARTHI
                          |
             +------------+------------+
             |                         |
        FRONTEND                  BACKEND
             |                         |
       React + TypeScript        Supabase
             |                         |
     +-------+-------+         +-------+--------+
     |       |       |         |       |        |
 Dashboard Inventory Logistics Database Auth  Realtime
     |       |       |         |       |        |
     +-------+-------+---------+-------+--------+
                     |
              INTEGRATION LAYER
                     |
          +----------+----------+
          |                     |
    Computer Vision        Location Sources
     Integration              / GPS
          |                     |
          +----------+----------+
                     |
                MAP SYSTEM
                     |
            Vehicle Tracking UI
```

---

# 3. TECHNOLOGY STACK

The following is the proposed technology stack for the project.

The final implementation should maintain compatibility between libraries and avoid unnecessary dependencies.

## 3.1 Frontend Technologies

### React

React will be used to build the frontend application.

Reasons:
- Component-based architecture.
- Reusable UI components.
- Large ecosystem.
- Efficient development of interactive interfaces.
- Good integration with APIs and database services.
- Suitable for dashboards and data-heavy applications.

### TypeScript

TypeScript will be used as the primary frontend programming language.

Reasons:
- Static type checking.
- Better handling of complex application data.
- Easier debugging.
- Better code maintainability.
- Improved autocomplete and development experience.
- Stronger integration between database schemas and frontend models.

### Vite

Vite will be used as the development and build tool.

It will provide:
- Fast local development.
- Hot module replacement.
- Optimized production builds.
- Simple configuration.

### Tailwind CSS

Tailwind CSS will be used for styling.

It will allow:
- Consistent design implementation.
- Responsive layouts.
- Reusable styling patterns.
- Faster UI development.
- Easier customization of components.

### shadcn/ui

shadcn/ui will be used as a source of accessible, reusable interface components.

It can provide:
- Buttons.
- Dialogs.
- Dropdowns.
- Tables.
- Form elements.
- Navigation components.
- Tooltips.
- Alerts.
- Sheets and side panels.

Components should be customized according to the SUPPLY SARTHI design system instead of using their default appearance everywhere.

### TanStack Query

TanStack Query will manage server-side data fetching and caching.

It will handle:
- API requests.
- Loading states.
- Error states.
- Cache management.
- Query invalidation.
- Background refetching.
- Synchronization after successful mutations.

This will avoid repeatedly fetching the same database information unnecessarily.

## 3.2 Backend Technologies

### Supabase

Supabase will be the primary backend infrastructure.

It provides:

- PostgreSQL database.
- Authentication.
- Realtime communication.
- File storage.
- Row Level Security.
- Database functions.
- Edge Functions.

Using Supabase will reduce the need to independently maintain several backend infrastructure services.

### PostgreSQL

PostgreSQL will be the primary database.

Reasons:
- Relational data architecture.
- Foreign key relationships.
- Transactions.
- Constraints.
- Indexing.
- Structured queries.
- Reliable inventory operations.
- Support for complex reporting queries.

### Backend Business Logic

Sensitive operations will be implemented using trusted server-side functionality.

Depending on the operation, this may use:
- PostgreSQL functions and RPC.
- Supabase Edge Functions.
- A dedicated backend service if required later.

Operations such as stock deduction, dispatch confirmation, stock transfers and role verification must not depend exclusively on frontend code.

## 3.3 Maps and Location Technologies

### Leaflet

Leaflet will be used to display interactive maps.

It will support:
- Vehicle markers.
- Shipment destinations.
- Route visualization.
- Location selection.
- Map zooming.
- Interactive map controls.

### OpenStreetMap-Compatible Map Tiles

OpenStreetMap-compatible tile data can be used for displaying geographical maps.

A suitable tile provider must be selected based on its licensing, attribution and usage policies.

The public OpenStreetMap tile servers should not be treated as unlimited free production infrastructure.

### Routing and Geocoding

Routing and geocoding will be handled separately from map rendering.

A routing provider calculates routes and estimated distances.

A geocoding provider converts addresses into geographical coordinates, while reverse geocoding converts coordinates into readable location information.

These services will be selected according to cost, availability and project requirements.

## 3.4 Development Languages

The main languages used in my portion of the project will be:

- TypeScript: Frontend application development.
- SQL: Database design, queries, functions and constraints.
- CSS: Styling where custom styles are required.
- HTML: Semantic interface structure.

---

# 4. FRONTEND ARCHITECTURE

The frontend will act as the main interaction layer between warehouse employees and the system.

It should present operational information in a clear, organized and easily understandable format.

The application will be designed primarily for desktop warehouse management systems while remaining responsive on tablets and mobile devices.

## 4.1 Overall Application Layout

The application will have a persistent navigation sidebar, a main content area and a top navigation bar.

### Sidebar

The sidebar will contain the following navigation sections:

```text
SUPPLY SARTHI

1. Overview

2. Inventory
   - All Products
   - Stock Overview
   - Stock Movements
   - Product Details

3. Warehouse
   - Warehouse Overview
   - Storage Locations
   - Location Occupancy

4. Logistics
   - Shipments
   - Dispatch Management
   - Vehicles
   - Live Tracking

5. Alerts

6. Reports

7. Settings
   - Organization Settings
   - User Management
   - Roles and Permissions
   - Application Preferences
```

The exact visible navigation options will depend on the user's role.

### Top Navigation Bar

The top navigation bar will include:

- Current page title.
- Global search.
- Notifications.
- User profile.
- Account settings.
- Logout option.

### Main Content Area

The main content area will display the selected module.

It will use reusable layouts, data tables, information cards, charts, maps and forms.

## 4.2 Design Philosophy

The interface should prioritize clarity, speed and usability over unnecessary visual effects.

The visual direction will be a modern enterprise dashboard.

Recommended design characteristics:

- Clean and consistent layouts.
- Clear typography.
- Neutral backgrounds.
- Organized information hierarchy.
- Compact data tables.
- Consistent spacing.
- Easily distinguishable status indicators.
- Minimal unnecessary animations.
- Responsive components.

### Suggested Color System

- Primary: Deep navy or blue.
- Background: Light neutral or slate.
- Surface: White.
- Success: Green.
- Warning: Amber.
- Critical: Red.
- Secondary: Slate or grey.

Colors must communicate meaning consistently throughout the application.

For example:
- Green: Active, successful or healthy.
- Amber: Pending or requires attention.
- Red: Critical, failed or unavailable.
- Grey: Inactive or neutral.

## 4.3 Reusable UI Components

The frontend should use reusable components rather than creating separate implementations for every screen.

Common components will include:

- Sidebar.
- Navigation bar.
- Dashboard cards.
- Data tables.
- Search inputs.
- Filter panels.
- Date pickers.
- Dropdown menus.
- Confirmation dialogs.
- Form components.
- Status badges.
- Notification panels.
- Loading indicators.
- Empty states.
- Error messages.
- Map components.

For example, the same data-table component should be reusable for products, vehicles, shipments and stock movements.

It should support configuration for:
- Columns.
- Sorting.
- Filtering.
- Pagination.
- Row actions.
- Loading states.
- Empty results.
- Search.

## 4.4 Frontend Folder Structure

The frontend should follow a feature-based architecture.

```text
src/
│
├── app/
│   ├── App.tsx
│   ├── router.tsx
│   ├── providers.tsx
│   └── layouts/
│       ├── AppLayout.tsx
│       └── AuthLayout.tsx
│
├── components/
│   ├── ui/
│   ├── tables/
│   ├── forms/
│   ├── charts/
│   ├── maps/
│   ├── navigation/
│   └── feedback/
│
├── features/
│   ├── dashboard/
│   ├── inventory/
│   ├── products/
│   ├── warehouse/
│   ├── locations/
│   ├── movements/
│   ├── logistics/
│   ├── shipments/
│   ├── vehicles/
│   ├── tracking/
│   ├── alerts/
│   ├── reports/
│   └── settings/
│
├── hooks/
│
├── services/
│   ├── inventory.service.ts
│   ├── warehouse.service.ts
│   ├── shipment.service.ts
│   ├── vehicle.service.ts
│   └── tracking.service.ts
│
├── lib/
│   ├── supabase/
│   ├── validation/
│   └── utils/
│
├── types/
│
├── locales/
│
└── styles/
```

Each feature should contain its own related components, types, hooks and validation logic wherever practical.

The frontend must remain modular as the application grows.

## 4.5 Frontend Data Management

The frontend will use the following separation:

- React state: Local UI state such as open dialogs, selected tabs and temporary form state.
- TanStack Query: Server data, caching and fetching.
- Supabase Realtime: Live updates from relevant database changes.
- Form validation: Validation before submitting user input.
- Backend validation: Final validation before any sensitive operation is accepted.

The frontend must never be treated as the final authority for stock quantities, user permissions or shipment transitions.

## 4.6 Application Language and Localization

The application will initially use English as its primary interface language.

The architecture should allow additional languages to be introduced later.

A localization system should be used so that application text is not hardcoded throughout individual components.

This will make it possible to support additional languages such as Hindi in the future.

The language system should cover:
- Navigation labels.
- Dashboard headings.
- Form labels.
- Button text.
- Validation messages.
- Notifications.
- Status descriptions.
- Date formatting.
- Number formatting.

Database field names and internal identifiers should remain consistent regardless of the selected interface language.

---

# 5. APPLICATION MODULES

The following modules will form the main frontend application.

## 5.1 Dashboard Module

The dashboard will provide a centralized overview of warehouse operations.

It should show the most important information without requiring users to open multiple modules.

### Dashboard KPI Cards

Proposed cards:

1. Total Products.
2. Total Stock Units.
3. Available Stock.
4. Incoming Stock.
5. Outgoing Stock.
6. Active Shipments.
7. Active Vehicles.
8. Recent Stock Movements.

### Dashboard Sections

The dashboard may include:

- Inventory summary.
- Stock distribution by warehouse.
- Recent stock movements.
- Shipment status overview.
- Vehicle activity.
- Low-stock notifications.
- Recent operational activity.
- Active shipment map.

### Data Handling

Dashboard statistics should be calculated through database queries, views or backend aggregation functions.

The frontend should not download the complete inventory database merely to calculate a few summary numbers.

---

## 5.2 Inventory Module

The inventory module will provide the interface for managing products and monitoring their stock.

### Product Management

The system should support:

- Adding products.
- Viewing product details.
- Updating product information.
- Deactivating products.
- Searching products.
- Filtering products.
- Sorting products.

### Product Information

Each product should contain:

- Product ID.
- SKU.
- Product name.
- Category.
- Description.
- Unit of measurement.
- Barcode, if available.
- Image, if available.
- Active/inactive status.
- Creation date.
- Last updated date.

### Product Details Page

The product details page should contain:

1. General product information.
2. Batch information.
3. Stock by warehouse.
4. Stock by storage location.
5. Stock movement history.
6. Related shipments.
7. Expiry information supplied by the expiry subsystem.

Products and batches must remain separate records because a single product can have multiple manufacturing batches.

### Inventory Overview

The overview should show:

- Total quantity on hand.
- Reserved quantity.
- Available quantity.
- Incoming quantity.
- Outgoing quantity.
- Quantity by warehouse.
- Quantity by storage location.

The system must distinguish between physically recorded stock and expected incoming stock.

---

## 5.3 Warehouse Management Module

This module will maintain information about warehouses and their internal storage locations.

### Warehouse Information

Each warehouse should contain:

- Warehouse ID.
- Warehouse name.
- Warehouse code.
- Address.
- Latitude.
- Longitude.
- Contact details, where required.
- Operational status.
- Creation timestamp.

### Storage Location Hierarchy

A warehouse may be divided into multiple physical storage areas.

The proposed hierarchy is:

```text
Warehouse
    |
    +-- Zone
          |
          +-- Aisle
                |
                +-- Rack
                      |
                      +-- Shelf
                            |
                            +-- Bin
```

These levels can be implemented as a hierarchy of location records rather than requiring a separate database table for every physical level.

### Location Information

Each location should contain:

- Location ID.
- Warehouse ID.
- Parent location ID.
- Location code.
- Location name.
- Location type.
- Capacity, if applicable.
- Status.
- Optional physical coordinates.

### Location Features

The application should support:

- Viewing all locations.
- Searching by location code.
- Viewing products stored at a location.
- Checking location occupancy.
- Viewing location capacity.
- Transferring products between locations.
- Selecting a destination during stock movement.

An example location identifier could be:

WH-01 / Z-A / AIS-03 / R-02 / BIN-04

This hierarchy makes it possible to identify the exact storage position of a product.

### Future Warehouse Visualization

A future version may provide an interactive two-dimensional warehouse layout.

It could include:
- Warehouse floor layout.
- Selectable storage racks.
- Color-coded occupancy.
- Searchable product locations.
- Location detail panels.

This feature should be implemented after the underlying location and inventory systems work correctly.

---

# 6. DATABASE ARCHITECTURE

The database will be built using PostgreSQL through Supabase.

The database should use relational design with properly defined primary keys, foreign keys, constraints and indexes.

The objective is to maintain consistent, reliable and structured warehouse data.

## 6.1 Database Design Principles

The database should follow these principles:

1. Every major entity should have a unique identifier.
2. Relationships should be defined using foreign keys.
3. Product information and batch information should be stored separately.
4. Stock should be associated with both a batch and a storage location.
5. Every stock-changing operation should generate a movement record.
6. Posted stock movements should not be silently overwritten.
7. Sensitive operations should be transactional.
8. Important actions should be auditable.
9. Organization-level data separation should be enforced.
10. Database permissions should protect sensitive information.

## 6.2 Proposed Database Tables

### A. organizations

Stores information about the company or organization using SUPPLY SARTHI.

Fields:
- id
- name
- organization_code
- created_at
- updated_at

### B. profiles

Stores user profile information associated with authenticated users.

Fields:
- id
- auth_user_id
- full_name
- email
- phone
- created_at
- updated_at

The authenticated user identifier should be connected to Supabase Auth.

### C. memberships

Defines which users belong to which organizations and what roles they have.

Fields:
- id
- organization_id
- user_id
- role
- status
- created_at

Suggested roles:
- Admin.
- Warehouse Manager.
- Inventory Staff.
- Logistics Staff.
- Viewer.

Warehouse-specific restrictions can be introduced through additional access relationships.

### D. warehouses

Stores warehouse information.

Fields:
- id
- organization_id
- name
- warehouse_code
- address
- latitude
- longitude
- status
- created_at
- updated_at

### E. locations

Stores internal warehouse storage locations.

Fields:
- id
- warehouse_id
- parent_location_id
- location_code
- location_name
- location_type
- capacity
- status
- created_at
- updated_at

The parent_location_id will allow locations to form a hierarchy.

### F. products

Stores the main product catalogue.

Fields:
- id
- organization_id
- sku
- name
- category
- description
- unit_of_measurement
- barcode
- image_url
- is_active
- created_at
- updated_at

The SKU should be unique within the relevant organization.

### G. batches

Stores product batch information.

Fields:
- id
- product_id
- batch_number
- manufacturing_date
- expiry_date
- created_at
- updated_at

The batch identifier is important for identifying different groups of the same product.

Manufacturing and expiry information may be supplied through the shared product-management and expiry integration workflow. Expiry calculations and expiry-management rules are not part of my ownership.

### H. stock_balances

Stores the current quantity of each batch at each warehouse location.

Fields:
- id
- warehouse_id
- location_id
- product_id
- batch_id
- quantity_on_hand
- quantity_reserved
- updated_at

The available quantity should be calculated as:

Available Quantity = Quantity on Hand - Quantity Reserved

Appropriate database constraints should prevent negative quantities.

A unique constraint should prevent duplicate balance records for the same batch and location combination.

### I. stock_movements

Records all stock-changing operations.

Fields:
- id
- organization_id
- product_id
- batch_id
- quantity
- movement_type
- source_location_id
- destination_location_id
- reference_type
- reference_id
- performed_by
- reason
- created_at

Possible movement types:

- Receipt.
- Putaway.
- Transfer.
- Dispatch.
- Return.
- Adjustment.
- Damage.
- Correction.

Movement records should preserve a historical record of what happened to stock.

Posted movements should be immutable. Corrections should be made through additional reversal or adjustment movements.

### J. vehicles

Stores vehicle information.

Fields:
- id
- organization_id
- vehicle_number
- vehicle_type
- capacity
- operational_status
- created_at
- updated_at

### K. shipments

Stores shipment and delivery information.

Fields:
- id
- organization_id
- warehouse_id
- vehicle_id
- shipment_number
- destination_address
- destination_latitude
- destination_longitude
- shipment_status
- scheduled_dispatch
- actual_dispatch
- delivered_at
- created_by
- created_at
- updated_at

### L. shipment_items

Stores products included in each shipment.

Fields:
- id
- shipment_id
- product_id
- batch_id
- quantity
- created_at

The batch reference ensures the application can identify the exact product batch being shipped.

### M. tracking_events

Stores historical vehicle location updates.

Fields:
- id
- vehicle_id
- shipment_id
- latitude
- longitude
- recorded_at
- received_at
- accuracy
- source
- event_identifier

The event_identifier should be unique where possible to prevent duplicate ingestion.

### N. vehicle_current_locations

Stores the latest accepted position of each vehicle.

Fields:
- vehicle_id
- latitude
- longitude
- recorded_at
- received_at
- accuracy
- source

This table allows the tracking interface to retrieve the latest vehicle location without repeatedly scanning the entire tracking history.

### O. audit_logs

Stores important administrative and operational activities.

Fields:
- id
- organization_id
- user_id
- action
- entity_type
- entity_id
- details
- created_at

This will help track who performed important operations and when they occurred.

## 6.3 Database Relationship Overview

```text
ORGANIZATION
    |
    +-- USERS / MEMBERSHIPS
    |
    +-- WAREHOUSES
    |       |
    |       +-- LOCATIONS
    |
    +-- PRODUCTS
    |       |
    |       +-- BATCHES
    |              |
    |              +-- STOCK BALANCES
    |              |
    |              +-- STOCK MOVEMENTS
    |
    +-- VEHICLES
    |       |
    |       +-- SHIPMENTS
    |              |
    |              +-- SHIPMENT ITEMS
    |              |
    |              +-- TRACKING EVENTS
    |
    +-- AUDIT LOGS
```

The actual database should use normalized relational structures rather than storing these relationships as duplicated text fields.

## 6.4 Stock Data Integrity

Stock information must be maintained consistently.

The system should distinguish between:

- Quantity on hand: Physically recorded quantity.
- Quantity reserved: Stock allocated to a shipment or other operation.
- Available quantity: Stock that can still be allocated.
- Incoming quantity: Expected stock that has not yet been received.
- Dispatched quantity: Stock already sent out.

Incoming stock must not be counted as physically available stock before receiving confirmation.

Stock balances must be updated through trusted backend operations.

For example, a location transfer should:

1. Verify the source location has sufficient stock.
2. Verify the destination location is valid.
3. Decrease quantity at the source.
4. Increase quantity at the destination.
5. Record the transfer movement.
6. Commit all changes together.

All these operations should happen inside one database transaction.

If the transaction fails, the operation should be rolled back completely.

## 6.5 Inventory Ledger and Stock Balances

The stock movement table will provide the historical inventory record.

The stock balance table will provide the current inventory state.

These two structures have different purposes.

- stock_movements: What happened historically.
- stock_balances: How much stock is currently recorded at each location.

Both must be updated consistently during every accepted stock-changing operation.

The application should not allow a user to modify the current stock balance directly without producing a corresponding movement record.

## 6.6 Database Indexing

Indexes should be created for fields frequently used in searches and relationships.

Examples:

- Product SKU.
- Product name, where appropriate.
- Product barcode.
- Warehouse ID.
- Location code.
- Batch number.
- Shipment number.
- Shipment status.
- Vehicle registration number.
- Tracking event vehicle ID and timestamp.
- Stock balance batch and location combination.

Indexes should be added according to actual query patterns and performance measurements rather than indiscriminately.

---

# 7. STOCK MANAGEMENT WORKFLOW

The inventory database and frontend must follow clearly defined stock workflows.

## 7.1 Receiving Stock

When products enter a warehouse:

1. Receive the product identification.
2. Identify the relevant batch.
3. Verify the quantity.
4. Select the destination warehouse.
5. Select the storage location.
6. Create a stock receipt operation.
7. Update the stock balance.
8. Record the stock movement.
9. Refresh the inventory interface.

If the product is new, the product record must be created or matched first.

## 7.2 Moving Stock Between Locations

A stock transfer should:

1. Select the product.
2. Select the relevant batch.
3. Select the source location.
4. Enter the quantity.
5. Select the destination location.
6. Validate stock availability.
7. Execute the transfer transaction.
8. Update both location balances.
9. Record the transfer.

## 7.3 Dispatching Stock

Dispatching should be treated as a controlled workflow.

The proposed sequence:

1. Create shipment.
2. Add shipment items.
3. Select product batches.
4. Validate available inventory.
5. Reserve required quantities, if reservations are enabled.
6. Assign vehicle.
7. Validate shipment details.
8. Confirm dispatch.
9. Deduct stock and record movements transactionally.
10. Update shipment status.
11. Begin tracking.

Shipment cancellation and reservation release must also be handled through controlled backend operations.

## 7.4 Returns and Corrections

The system should allow return and stock-correction workflows.

These should not silently erase old movement records.

Instead, the application should create corresponding additional movements with a reason and reference to the original operation where applicable.

---

# 8. MAPS AND LIVE TRACKING ARCHITECTURE

Maps and vehicle tracking will be one of the major interactive features of SUPPLY SARTHI.

The system needs to show where warehouses are located, where shipments are going and where vehicles are currently positioned when location data is available.

There are two different mapping requirements:

1. Internal warehouse location visualization.
2. External vehicle and transportation tracking.

These should be maintained as separate features.

## 8.1 Map System Architecture

Leaflet will be used for map visualization.

The application will obtain geographical information through:

- Warehouse coordinates.
- Shipment destination coordinates.
- Vehicle location updates.
- Routing service responses.
- Geocoding service responses, where required.

The map provider is responsible for rendering maps.

The routing provider is responsible for calculating routes.

The location source is responsible for supplying actual vehicle coordinates.

These services should not be treated as interchangeable.

## 8.2 Warehouse Location Visualization

Every warehouse should store its geographical coordinates.

The warehouse interface should display:

- Warehouse address.
- Warehouse marker.
- Warehouse name.
- Operational status.
- Available warehouse details.

A future version may provide a geographical map showing all warehouses associated with an organization.

## 8.3 Internal Warehouse Mapping

The internal warehouse mapping feature is separate from outdoor geographical maps.

It should eventually allow users to visualize the physical warehouse layout.

Possible features:

- Floor layout.
- Storage zones.
- Racks and shelves.
- Bin identification.
- Occupancy indicators.
- Product location search.
- Selectable locations.

The first version should use the location hierarchy in the database.

Interactive floor plans can be added after the database and location management system are functional.

## 8.4 Vehicle Tracking

The tracking system should show the current known geographical position of vehicles.

Each vehicle may be connected to an active shipment.

The tracking interface should show:

- Vehicle registration number.
- Assigned shipment.
- Current location.
- Destination.
- Last location update.
- Shipment status.
- Route, where available.

The application should use current-location records for efficiently loading vehicle positions.

Historical tracking events should be stored separately.

## 8.5 Location Data Sources

Actual live tracking requires an actual source of geographical coordinates.

Possible sources include:

- GPS hardware installed in vehicles.
- An authorized driver's mobile device.
- An authorized tracking application.
- A third-party fleet tracking service.

For the initial demonstration, simulated location data may be used.

However, simulated location updates must always be clearly identified as simulated.

A simulated marker moving across the map must not be presented as an actual GPS-tracked vehicle.

## 8.6 Location Update Data Structure

Each accepted location update should contain:

```json
{
  "event_id": "unique-event-id",
  "vehicle_id": "vehicle-id",
  "shipment_id": "shipment-id",
  "latitude": 22.7196,
  "longitude": 75.8577,
  "recorded_at": "2026-12-16T08:00:00Z",
  "received_at": "2026-12-16T08:00:02Z",
  "accuracy": 10,
  "source": "driver_device"
}
```

The coordinates above are illustrative.

The system should validate:

- Vehicle identification.
- Shipment association.
- Geographic coordinate ranges.
- Timestamp validity.
- Event uniqueness.
- Source authentication.
- Whether the update is older than the currently accepted location.

Invalid or duplicate updates must not overwrite valid location information.

## 8.7 Location Ingestion Workflow

The proposed workflow is:

```text
Vehicle GPS / Driver Device
           |
           v
Location Ingestion Endpoint
           |
           v
Authentication and Validation
           |
           v
Duplicate Event Check
           |
           v
Timestamp Validation
           |
           v
Update Current Vehicle Location
           |
           v
Store Historical Tracking Event
           |
           v
Realtime Notification
           |
           v
Frontend Tracking Map
```

The ingestion endpoint should be protected by authentication and rate limiting.

A public endpoint accepting arbitrary coordinates without validation would make the tracking system unreliable and vulnerable to manipulated data.

## 8.8 Current Location and Historical Location

These should be stored separately.

The current-location table contains only the latest accepted location for each vehicle.

The historical tracking table contains previous accepted location updates.

This separation provides two benefits:

1. The live tracking interface can retrieve the latest position quickly.
2. Historical records can be queried when reviewing previous vehicle movement.

The application should also consider retention rules for historical GPS data because tracking history can grow rapidly.

## 8.9 Realtime Vehicle Updates

Supabase Realtime can be used to notify connected clients when vehicle positions or shipment statuses change.

The general process:

1. A new location update is received.
2. The update passes validation.
3. The current vehicle location is updated.
4. A tracking event is recorded.
5. Relevant authorized clients receive an update.
6. The corresponding map marker moves to the latest accepted coordinates.

Subscriptions should be scoped to the organization, warehouse or permitted shipment.

Every connected user should not automatically receive every vehicle update.

Location events should be sent at a practical frequency rather than unnecessarily broadcasting every possible GPS reading.

## 8.10 Tracking Status Indicators

The interface should not assume that the latest known location is always current.

It should display:

- Live/Fresh: Location is within the configured freshness threshold.
- Delayed: Updates are arriving later than expected.
- Stale: The last update is too old to confidently represent the current location.
- Offline: The location source is not currently communicating.

The interface should display the timestamp of the last accepted update.

## 8.11 Route Visualization

The map should display:

- Vehicle's latest location.
- Shipment destination.
- Planned route, where available.
- Route distance, where available.
- Estimated arrival, where supported by the routing provider.

A route displayed on the map should not be confused with actual vehicle movement.

Estimated arrival information should be identified as an estimate rather than a guaranteed delivery time.

---

# 9. LOGISTICS AND DISPATCH MODULE

The logistics module will connect inventory management with transportation operations.

It will allow warehouse personnel to create shipments, add products, assign vehicles and manage dispatch status.

## 9.1 Shipment Management

Users should be able to:

- Create shipments.
- View all shipments.
- Add shipment items.
- Update shipment information.
- Assign vehicles.
- Monitor shipment status.
- View shipment history.
- Cancel eligible shipments.

## 9.2 Shipment Lifecycle

The proposed shipment lifecycle is:

```text
Draft
  |
  v
Ready
  |
  v
Assigned
  |
  v
Dispatched
  |
  v
In Transit
  |
  +------> Delivery Failed
  |              |
  |              v
  |          In Transit
  |
  v
Delivered
```

Cancellation should only be permitted for eligible shipment states.

The backend must validate every status transition.

Users must not be able to arbitrarily change a shipment from Draft to Delivered without passing the required operational steps.

## 9.3 Vehicle Assignment

The logistics interface should show:

- Available vehicles.
- Assigned vehicles.
- Vehicle registration number.
- Vehicle type.
- Capacity.
- Operational status.

When assigning a vehicle, the system should validate that the vehicle is eligible for the shipment.

A vehicle should not be assigned to conflicting active shipments unless the operational rules explicitly allow it.

## 9.4 Dispatch Confirmation

When dispatch is confirmed:

1. Validate the shipment.
2. Confirm the vehicle assignment.
3. Verify the shipment quantities.
4. Verify inventory availability or reservation.
5. Deduct the required stock.
6. Record stock movements.
7. Update shipment status.
8. Record dispatch time.
9. Begin the tracking workflow.

The stock deduction and shipment status transition should be coordinated transactionally.

If the operation fails, the system should not leave the shipment marked as dispatched while the corresponding inventory remains unchanged.

---

# 10. AUTHENTICATION AND AUTHORIZATION

The application will use Supabase Authentication.

Users will have authenticated accounts and organization memberships.

## 10.1 Proposed User Roles

### Admin
- Full organization-level access.
- User management.
- Warehouse management.
- Product management.
- Inventory access.
- Shipment and vehicle access.
- Settings and reports.

### Warehouse Manager
- Warehouse oversight.
- Inventory visibility.
- Stock movement management.
- Location management.
- Shipment oversight.

### Inventory Staff
- Product viewing.
- Receiving stock.
- Stock movement operations.
- Location management according to permissions.

### Logistics Staff
- Shipment management.
- Vehicle assignment.
- Dispatch management.
- Tracking access.

### Viewer
- Read-only access to permitted data.

The exact role permissions should be finalized with the team's actual warehouse workflow.

## 10.2 Security Architecture

Security must be enforced at the database and backend levels.

Requirements:

- Supabase Auth for user authentication.
- Organization membership verification.
- PostgreSQL Row Level Security.
- Warehouse-level access restrictions where applicable.
- Backend validation for important operations.
- Secure storage of external API credentials.
- Audit records for sensitive changes.

The Supabase service-role key must never be exposed in frontend code.

Frontend role checks are useful for controlling what users see, but they are not a replacement for backend authorization.

---

# 11. BACKEND API AND SERVICE ARCHITECTURE

The application should expose clear logical operations for each feature.

Even when using Supabase directly, the development process should maintain organized service interfaces.

## 11.1 Product Operations

```text
GET    /api/products
GET    /api/products/:id
POST   /api/products
PATCH  /api/products/:id
```

These operations support product creation, viewing, editing and management.

## 11.2 Warehouse Operations

```text
GET    /api/warehouses
GET    /api/warehouses/:id
POST   /api/warehouses
PATCH  /api/warehouses/:id

GET    /api/locations
GET    /api/locations/:id
POST   /api/locations
PATCH  /api/locations/:id
```

## 11.3 Inventory Operations

```text
GET    /api/inventory
GET    /api/inventory/:productId/locations
GET    /api/movements

POST   /api/inventory/receive
POST   /api/inventory/transfer
POST   /api/inventory/adjust
```

The actual stock-changing operations should use trusted backend functions or transactional operations.

## 11.4 Shipment Operations

```text
GET    /api/shipments
GET    /api/shipments/:id
POST   /api/shipments
POST   /api/shipments/:id/assign
POST   /api/shipments/:id/dispatch
POST   /api/shipments/:id/cancel
POST   /api/shipments/:id/deliver
```

## 11.5 Vehicle and Tracking Operations

```text
GET    /api/vehicles
GET    /api/vehicles/:id

GET    /api/tracking/vehicles
GET    /api/tracking/vehicles/:id/history
GET    /api/shipments/:id/tracking

POST   /api/tracking/location
```

These paths are logical application API contracts. They do not require creating a separate Express server immediately.

Reads can use properly secured Supabase queries, and sensitive mutations can use database functions or Edge Functions.

---

# 12. COMPUTER VISION AND EXPIRY SYSTEM INTEGRATION

The computer vision and expiry-management implementations belong to Taha.

My responsibility is to ensure that the main application can communicate with these systems through defined data contracts.

The integration should be planned from the beginning rather than added as an afterthought.

## 12.1 Computer Vision Integration

The computer vision subsystem may identify materials entering or leaving the warehouse.

The main application should be capable of receiving structured events containing:

- Unique event ID.
- Event type.
- Product identifier.
- Batch identifier, if known.
- Detected quantity.
- Direction of movement.
- Warehouse identifier.
- Location identifier, if available.
- Detection timestamp.
- Confidence score.

Example event:

```json
{
  "event_id": "evt_001",
  "event_type": "material_detected",
  "product_id": "prd_001",
  "batch_id": "bat_001",
  "quantity": 12,
  "direction": "inbound",
  "warehouse_id": "wh_001",
  "location_id": "loc_001",
  "occurred_at": "2026-12-16T08:00:00Z",
  "confidence": 0.97
}
```

This is an illustrative integration structure, not a finalized output format from the computer vision system.

### Integration Requirements

- Every event must have a unique identifier.
- Events must be authenticated.
- Duplicate events must not create duplicate stock movements.
- Invalid product identifiers must be rejected or flagged.
- Low-confidence detections should require review.
- Detection metadata should be retained for audit purposes.
- Stock updates should happen only after the relevant validation and confirmation rules are satisfied.

### Recommended Initial Workflow

Computer Vision Detection → Application Receives Event → Event Validation → Pending Movement → Authorized User Review → Approved Stock Movement → Inventory Update.

This creates a safety layer between automated detection and actual inventory changes.

The precise process will be finalized jointly with Taha.

## 12.2 Expiry Integration

The database will contain batch identification and relevant manufacturing/expiry information.

The expiry subsystem will be responsible for its own expiry-management logic.

The application should be capable of displaying information such as:

- Batch expiry date.
- Expiry status.
- Upcoming expiry alerts.
- Related product.
- Related warehouse location.
- Quantity affected.

The application should consume the expiry subsystem's validated results rather than independently recreating its calculation logic.

The shared integration contract must define how expiry information is created, updated, returned and displayed.

---

# 13. REALTIME SYNCHRONIZATION

Multiple users may access SUPPLY SARTHI simultaneously.

The system must maintain consistent information across connected devices.

For example:

If one warehouse employee completes a stock transfer, another employee viewing the same inventory should receive the updated information.

Realtime should support:

- Stock updates.
- Stock movement notifications.
- Shipment status changes.
- Vehicle location updates.
- Important operational alerts.

Supabase Realtime can be used for database change notifications.

The frontend should subscribe only to the data relevant to the current user and organization.

After receiving a realtime event, the relevant TanStack Query cache should be updated or invalidated.

Realtime notifications should not replace database validation or transaction handling.

The database remains the authoritative source of application data.

---

# 14. REPORTS AND ANALYTICS

The reporting module will provide managers with an overview of warehouse operations.

Possible reports include:

### Inventory Reports
- Current inventory.
- Stock by product.
- Stock by warehouse.
- Stock by storage location.
- Stock movement history.
- Incoming and outgoing quantities.

### Shipment Reports
- Total shipments.
- Delivered shipments.
- Pending shipments.
- Failed deliveries.
- Shipment history.
- Vehicle utilization.

### Operational Reports
- Recent activity.
- Warehouse stock distribution.
- Product movement summaries.
- Frequently moved products.
- Location occupancy.

Reports should use database views or backend aggregation rather than loading unnecessarily large raw datasets into the browser.

The reporting system should allow filtering by relevant dates, warehouses, products and shipment statuses.

---

# 15. SECURITY, VALIDATION AND DATA INTEGRITY

The system handles operational inventory data, so incorrect updates can lead to misleading stock information.

The following rules are essential.

## 15.1 Input Validation

All forms should validate:

- Required fields.
- Data types.
- Quantity values.
- Valid dates.
- Product identifiers.
- Warehouse identifiers.
- Location identifiers.
- Shipment associations.

Frontend validation should improve user experience.

Backend validation should enforce the actual rules.

## 15.2 Database Integrity

Use:

- Primary keys.
- Foreign keys.
- Unique constraints.
- Not-null constraints.
- Check constraints.
- Appropriate indexes.
- Transactional functions.

Quantities should not become negative.

Duplicate stock movements should be prevented through idempotency and unique operation identifiers where appropriate.

## 15.3 Auditability

Important operations should record:

- Who performed the operation.
- What operation happened.
- Which record was affected.
- When it happened.
- Relevant reference information.

This is especially important for dispatches, stock adjustments, user changes and automated detection integration.

## 15.4 Error Handling

The application should distinguish between:

- Validation errors.
- Authentication errors.
- Permission errors.
- Database errors.
- Network errors.
- External service failures.

Errors should be displayed in an understandable way without exposing secrets or internal database details.

---

# 16. TESTING ARCHITECTURE

The project will use multiple layers of testing.

## 16.1 Unit Testing

Test independent business logic:

- Quantity calculations.
- Availability calculations.
- Input validation.
- Shipment status transitions.
- Location formatting.
- Data transformation.

## 16.2 Database Testing

Test:

- Foreign key relationships.
- Database constraints.
- Transaction rollback.
- Stock movement integrity.
- Organization isolation.
- Role-based access.
- Duplicate event prevention.

## 16.3 Integration Testing

Test communication between:

- Frontend and Supabase.
- Inventory and warehouse modules.
- Inventory and dispatch modules.
- Tracking ingestion and database.
- Computer vision event integration.
- Expiry information integration.
- Realtime subscriptions.

## 16.4 End-to-End Testing

Test complete operational journeys.

Example:

Login → View Inventory → Select Product → Create Shipment → Assign Vehicle → Dispatch → View Tracking → Complete Delivery.

## 16.5 Important Failure Scenarios

The system should specifically be tested against:

- Two users attempting to dispatch the same available stock.
- Duplicate computer vision events.
- Unauthorized inventory modifications.
- Vehicle location source disconnecting.
- Out-of-order GPS events.
- Shipment cancellation.
- Failed stock transactions.
- Incorrect product or location identifiers.
- Realtime subscription interruption.
- Network disconnection during a sensitive operation.

---

# 17. DEVELOPMENT PHASES AND IMPLEMENTATION ROADMAP

Development will happen incrementally.

Each phase should be completed and tested before building heavily on top of it.

The goal is to maintain a functional system throughout development rather than generating the entire application in one go.

## PHASE 0: ARCHITECTURE AND PROJECT FOUNDATION

Objective: Establish the technical foundation.

Tasks:
- Finalize application architecture.
- Finalize technology stack.
- Create GitHub repository.
- Initialize React, TypeScript and Vite.
- Configure Tailwind CSS.
- Configure reusable UI components.
- Create frontend folder structure.
- Set up Supabase project.
- Define environment variables.
- Create initial database migrations.
- Establish shared integration contracts.
- Create architecture documentation.

Expected result:

A functional development environment with a clearly defined architecture and database foundation.

## PHASE 1: AUTHENTICATION AND APPLICATION SHELL

Objective: Build the initial working application.

Tasks:
- Create login interface.
- Create authentication workflow.
- Create user profile structure.
- Create organization membership structure.
- Implement role-based access.
- Configure Row Level Security.
- Build sidebar.
- Build top navigation.
- Build application layout.
- Add loading, error and empty states.

Expected result:

Users can securely log in and access the correct application areas based on their permissions.

## PHASE 2: DATABASE AND INVENTORY FOUNDATION

Objective: Build the core warehouse data model.

Tasks:
- Create product table.
- Create batch table.
- Create warehouse table.
- Create location table.
- Create stock balance table.
- Create stock movement table.
- Define relationships.
- Define indexes and constraints.
- Implement product CRUD.
- Implement warehouse CRUD.
- Implement location CRUD.
- Implement stock receipt.
- Implement stock transfer.
- Implement inventory overview.
- Implement movement history.

Expected result:

The application can manage warehouse structure, products and inventory records.

## PHASE 3: LOGISTICS AND DISPATCH

Objective: Connect inventory with transportation workflows.

Tasks:
- Create vehicle management.
- Implement shipment creation.
- Implement shipment item management.
- Implement vehicle assignment.
- Implement reservation workflow if required.
- Implement stock validation.
- Implement dispatch confirmation.
- Implement transactional stock deduction.
- Implement delivery status.
- Implement shipment history.

Expected result:

Users can create shipments, allocate stock, assign vehicles and manage dispatch operations.

## PHASE 4: MAPS AND LIVE TRACKING

Objective: Introduce geographical visualization and location updates.

Tasks:
- Integrate Leaflet.
- Configure the map tile provider.
- Display warehouse markers.
- Display shipment destinations.
- Develop vehicle marker components.
- Develop location ingestion endpoint.
- Implement location validation.
- Implement current location storage.
- Implement tracking event history.
- Implement realtime subscriptions.
- Display location freshness.
- Implement route visualization.

Expected result:

The application can display vehicle positions and shipment routes using actual or clearly labelled simulated location data.

## PHASE 5: DASHBOARD AND ANALYTICS

Objective: Provide an operational overview.

Tasks:
- Implement dashboard KPI cards.
- Create inventory summary queries.
- Create shipment summary queries.
- Implement warehouse stock charts.
- Implement movement history charts.
- Display active shipments.
- Display alerts.
- Add reporting filters.
- Optimize database queries.

Expected result:

Managers can monitor essential warehouse activities from one interface.

## PHASE 6: INTEGRATION AND FINAL HARDENING

Objective: Connect the platform with the remaining project systems.

Tasks:
- Integrate computer vision events.
- Integrate expiry information.
- Test shared data contracts.
- Verify stock integrity.
- Test authorization.
- Test realtime synchronization.
- Test failure handling.
- Perform end-to-end testing.
- Optimize frontend loading.
- Optimize database queries.
- Prepare deployment.
- Prepare demonstration workflows.

Expected result:

A functional and integrated SUPPLY SARTHI platform.

---

# 18. PERFORMANCE AND SCALABILITY

The architecture should be designed so the application remains responsive as the number of products, stock records, users and tracking events grows.

## 18.1 Frontend Performance

- Use component reuse.
- Lazy-load larger modules where appropriate.
- Use pagination for large tables.
- Avoid rendering huge datasets simultaneously.
- Cache frequently requested server data.
- Refetch only affected queries.
- Optimize images.
- Avoid unnecessary component re-rendering.

## 18.2 Database Performance

- Use appropriate indexes.
- Avoid unnecessary repeated queries.
- Use database views or aggregation queries where useful.
- Use pagination for large data collections.
- Keep relationships normalized.
- Avoid fetching unused columns.
- Monitor slow queries.

## 18.3 Tracking Performance

- Separate current location from historical location.
- Avoid loading complete tracking history for every map refresh.
- Scope realtime subscriptions.
- Control the frequency of location updates.
- Retain only the historical detail required by the application.
- Consider batching or archiving high-volume location data later.

## 18.4 Network Performance

The frontend should avoid repeatedly fetching the same information.

TanStack Query caching should be configured sensibly.

When users open a module, the necessary data should be fetched and cached.

Realtime events should update or invalidate only the relevant data.

A complete refresh of every module after every small database update should be avoided.

---

# 19. DEPLOYMENT ARCHITECTURE

The application will require separate development and production environments.

## Development Environment

Used for:
- Local coding.
- Testing.
- Database migrations.
- Debugging.
- Integration testing.

## Production Environment

Used for:
- Demonstration.
- Deployment.
- Actual application access.
- Production database operations.

The frontend can be deployed through a suitable web hosting provider such as Vercel or another compatible platform.

Supabase will provide the managed backend infrastructure.

Deployment requirements:

- Secure environment variables.
- Production database configuration.
- Correct authentication redirect URLs.
- Database migrations.
- RLS policies.
- HTTPS.
- Error monitoring.
- Backup planning.
- External service credential management.

Development and production credentials must never be mixed.

---

# 20. PRIORITY CLASSIFICATION

Not every feature needs to be implemented immediately.

The development priorities should be:

## Essential MVP Features

- Authentication.
- Application dashboard.
- Product catalogue.
- Warehouse management.
- Storage location management.
- Inventory records.
- Stock movement history.
- Shipment management.
- Vehicle assignment.
- Basic dispatch workflow.
- Basic map integration.
- Vehicle location display.
- Database security.

## Important Enhancements

- Realtime synchronization.
- Advanced dashboard analytics.
- Historical vehicle tracking.
- Warehouse occupancy visualization.
- Advanced report filtering.
- Notifications.
- Multilingual interface.
- Detailed audit logs.

## Future Enhancements

- Interactive warehouse floor plans.
- Advanced route optimization.
- Fleet analytics.
- Advanced operational reporting.
- Mobile driver application.
- Offline workflows.
- Predictive stock analysis.

The first priority must always be correct inventory data and reliable shipment operations.

---

# 21. PROJECT DOCUMENTATION AND MAINTENANCE

The project should maintain permanent technical documentation throughout development.

Recommended documentation structure:

```text
docs/
│
├── ARCHITECTURE.md
│
├── DATABASE_SCHEMA.md
│
├── IMPLEMENTATION_PLAN.md
│
├── API_CONTRACTS.md
│
├── INTEGRATION_CONTRACTS.md
│
├── AUTHENTICATION_AND_SECURITY.md
│
├── TRACKING_ARCHITECTURE.md
│
├── TESTING.md
│
└── CHANGELOG.md
```

### ARCHITECTURE.md

Contains the overall project architecture, technology decisions and module responsibilities.

### DATABASE_SCHEMA.md

Contains all database tables, columns, relationships, indexes and constraints.

### IMPLEMENTATION_PLAN.md

Contains the development phases, tasks, dependencies and completion status.

### API_CONTRACTS.md

Contains the API operations, input formats, output formats and validation rules.

### INTEGRATION_CONTRACTS.md

Defines communication between the main platform, computer vision subsystem and expiry-management subsystem.

### AUTHENTICATION_AND_SECURITY.md

Documents user roles, permissions, RLS policies and security decisions.

### TRACKING_ARCHITECTURE.md

Documents location ingestion, GPS sources, current-location storage, history and realtime updates.

### TESTING.md

Contains test cases, test results and critical failure scenarios.

### CHANGELOG.md

Records major implementation changes and architecture decisions.

Documentation should be updated whenever a significant system decision changes.

---

# 22. FINAL RESPONSIBILITY SUMMARY

My responsibility is to develop the main application platform of SUPPLY SARTHI.

This includes the following:

## FRONTEND

- User interface.
- User experience.
- Design system.
- Navigation.
- Application dashboard.
- Inventory interface.
- Warehouse interface.
- Logistics interface.
- Responsive layouts.
- Application language and localization.
- Frontend-backend integration.

## DATABASE AND BACKEND

- PostgreSQL schema.
- Product catalogue.
- Batch and stock records.
- Warehouse and location records.
- Inventory movement history.
- Vehicle records.
- Shipment records.
- Authentication.
- Authorization.
- Database constraints.
- Transactional operations.
- Realtime synchronization.
- API and service architecture.

## MAPS AND LIVE TRACKING

- Geographical map integration.
- Warehouse visualization.
- Shipment destination visualization.
- Vehicle location display.
- Location ingestion.
- Current vehicle position.
- Tracking history.
- Route visualization.
- Realtime tracking updates.

## INTEGRATION

- Communication with computer vision outputs.
- Communication with expiry-management outputs.
- Data validation.
- Event handling.
- Inventory synchronization.
- Testing and deployment.

---

# 23. FINAL ARCHITECTURAL OBJECTIVE

The final objective of my development work is to create a stable, secure, modular and functional application platform that serves as the central interface for SUPPLY SARTHI.

The application should allow warehouse personnel to manage products, understand stock availability, identify storage locations, perform stock movements, create shipments, assign vehicles and monitor transportation.

All important operational data should be maintained in a centralized relational database.

All stock-changing activities should be validated and recorded.

All connected users should receive relevant updates without requiring unnecessary manual refreshes.

Maps should provide geographical visibility, while vehicle tracking should use validated location information from an actual source or clearly labelled simulated data.

The platform should also support integration with the separate computer vision and expiry-management subsystems through documented data contracts.

The development strategy will prioritize reliability, clear architecture, maintainability and working functionality over unnecessary complexity.

**The intended outcome is not merely a warehouse dashboard, but a centralized warehouse management platform that connects inventory, storage, dispatch and transportation into one organized system.**
