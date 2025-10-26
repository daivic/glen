# Technical Design Document: Glen Backend Data Model and Interactions

This document outlines the proposed data model for the Glen backend, focusing on the core functionalities identified as Phase 1 (P0s) in the Glen Product Requirement Document (PRD) and Glen Roadmap. It also details the backend interactions required to support these functionalities.

## 1. Introduction

Glen is a property management platform designed to streamline the rental process for landlords (hosts) and tenants (guests). This TDD covers the foundational data structures and API interactions necessary to support the MVP features, including property listing, tenant application, basic communication, and initial lease management.

## 2. Core Entities and Data Model

The following entities represent the primary data structures for Glen's backend. Relationships between entities are indicated.

### 2.1. User

Represents platform users who can act as hosts (property owners) and/or guests (tenants). A user's role is determined by their relationships: owning properties makes them a host, having applications or leases makes them a guest.

| Field Name      | Data Type | Description                              | Constraints                                                        |
| --------------- | --------- | ---------------------------------------- | ------------------------------------------------------------------ |
| `user_id`       | UUID      | Unique identifier for the user.          | Primary Key                                                        |
| `email`         | String    | User's email address.                    | Unique, Not Null                                                   |
| `password_hash` | String    | Hashed password for user authentication. | Not Null                                                           |
| `first_name`    | String    | User's first name.                       | Optional                                                           |
| `last_name`     | String    | User's last name.                        | Optional                                                           |
| `phone_number`  | String    | User's phone number.                     | Optional                                                           |
| `created_at`    | Timestamp | Timestamp of user creation.              | Not Null, Default: Current Timestamp                               |
| `updated_at`    | Timestamp | Timestamp of last user update.           | Not Null, Default: Current Timestamp, On Update: Current Timestamp |

### 2.2. Property

Represents a rental property listed by a host.

| Field Name       | Data Type                    | Description                                                                | Constraints                                                        |
| ---------------- | ---------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `property_id`    | UUID                         | Unique identifier for the property.                                        | Primary Key                                                        |
| `host_id`        | UUID                         | Foreign key referencing the `User` (host) who owns the property.           | Not Null, Foreign Key (User.user_id)                               |
| `property_type`  | Enum (ROOM, HOME, APARTMENT) | Type of property.                                                          | Not Null                                                           |
| `address_line1`  | String                       | Street address line 1\.                                                    | Not Null                                                           |
| `address_line2`  | String                       | Street address line 2\.                                                    | Optional                                                           |
| `city`           | String                       | City of the property.                                                      | Not Null                                                           |
| `state`          | String                       | State of the property.                                                     | Not Null                                                           |
| `zip_code`       | String                       | Zip code of the property.                                                  | Not Null                                                           |
| `description`    | Text                         | Detailed description of the property.                                      | Optional                                                           |
| `rent_amount`    | Decimal(10, 2\)              | Monthly rent amount.                                                       | Not Null, Greater than 0                                           |
| `bedrooms`       | Integer                      | Number of bedrooms.                                                        | Optional                                                           |
| `bathrooms`      | Decimal(3, 1\)               | Number of bathrooms.                                                       | Optional                                                           |
| `square_footage` | Integer                      | Square footage of the property.                                            | Optional                                                           |
| `is_available`   | Boolean                      | Indicates if the property is currently available for rent.                 | Not Null, Default: True                                            |
| `amenities`      | JSONB                        | JSON array of selected amenities (e.g., `["washer", "dryer", "parking"]`). | Optional                                                           |
| `created_at`     | Timestamp                    | Timestamp of property listing.                                             | Not Null, Default: Current Timestamp                               |
| `updated_at`     | Timestamp                    | Timestamp of last property update.                                         | Not Null, Default: Current Timestamp, On Update: Current Timestamp |

### 2.3. PropertyImage

Stores URLs of images associated with a property.

| Field Name    | Data Type | Description                                           | Constraints                                  |
| ------------- | --------- | ----------------------------------------------------- | -------------------------------------------- |
| `image_id`    | UUID      | Unique identifier for the image.                      | Primary Key                                  |
| `property_id` | UUID      | Foreign key referencing the `Property` it belongs to. | Not Null, Foreign Key (Property.property_id) |
| `image_url`   | String    | URL of the property image.                            | Not Null                                     |
| `order_index` | Integer   | Order in which the image should be displayed.         | Optional                                     |
| `uploaded_at` | Timestamp | Timestamp when the image was uploaded.                | Not Null, Default: Current Timestamp         |

### 2.4. Application

Represents a tenant's application for a property.

| Field Name           | Data Type                                     | Description                                                                                                       | Constraints                                                        |
| -------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `application_id`     | UUID                                          | Unique identifier for the application.                                                                            | Primary Key                                                        |
| `guest_id`           | UUID                                          | Foreign key referencing the `User` (guest) who submitted the application.                                         | Not Null, Foreign Key (User.user_id)                               |
| `property_id`        | UUID                                          | Foreign key referencing the `Property` the application is for.                                                    | Not Null, Foreign Key (Property.property_id)                       |
| `status`             | Enum (PENDING, APPROVED, REJECTED, WITHDRAWN) | Current status of the application.                                                                                | Not Null, Default: PENDING                                         |
| `personal_info`      | JSONB                                         | JSON object containing personal details (e.g., `{"dob": "YYYY-MM-DD", "ssn_last4": "XXXX"}`).                     | Optional, Sensitive Data                                           |
| `rental_history`     | JSONB                                         | JSON array of previous rental addresses and landlord contacts.                                                    | Optional                                                           |
| `employment_details` | JSONB                                         | JSON object containing employment information (e.g., `{"employer": "Company", "title": "Role", "income": 5000}`). | Optional                                                           |
| `submitted_at`       | Timestamp                                     | Timestamp when the application was submitted.                                                                     | Not Null, Default: Current Timestamp                               |
| `updated_at`         | Timestamp                                     | Timestamp of last application update.                                                                             | Not Null, Default: Current Timestamp, On Update: Current Timestamp |

### 2.5. Lease

Represents a lease agreement for a property.

| Field Name           | Data Type       | Description                                                       | Constraints                                                        |
| -------------------- | --------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------ |
| `lease_id`           | UUID            | Unique identifier for the lease.                                  | Primary Key                                                        |
| `property_id`        | UUID            | Foreign key referencing the `Property` the lease is for.          | Not Null, Foreign Key (Property.property_id)                       |
| `guest_id`           | UUID            | Foreign key referencing the `User` (guest/tenant) on the lease.   | Not Null, Foreign Key (User.user_id)                               |
| `host_id`            | UUID            | Foreign key referencing the `User` (host/landlord) for the lease. | Not Null, Foreign Key (User.user_id)                               |
| `start_date`         | Date            | Start date of the lease.                                          | Not Null                                                           |
| `end_date`           | Date            | End date of the lease.                                            | Not Null, Must be after start_date                                 |
| `rent_amount`        | Decimal(10, 2\) | Monthly rent amount as per the lease.                             | Not Null, Greater than 0                                           |
| `security_deposit`   | Decimal(10, 2\) | Security deposit amount.                                          | Optional                                                           |
| `lease_document_url` | String          | URL to the uploaded lease agreement PDF.                          | Optional (for manually uploaded)                                   |
| `created_at`         | Timestamp       | Timestamp when the lease record was created.                      | Not Null, Default: Current Timestamp                               |
| `updated_at`         | Timestamp       | Timestamp of last lease update.                                   | Not Null, Default: Current Timestamp, On Update: Current Timestamp |

### 2.6. Message

Represents a communication message between a host and a guest.

| Field Name       | Data Type | Description                                                       | Constraints                                        |
| ---------------- | --------- | ----------------------------------------------------------------- | -------------------------------------------------- |
| `message_id`     | UUID      | Unique identifier for the message.                                | Primary Key                                        |
| `sender_id`      | UUID      | Foreign key referencing the `User` who sent the message.          | Not Null, Foreign Key (User.user_id)               |
| `receiver_id`    | UUID      | Foreign key referencing the `User` who received the message.      | Not Null, Foreign Key (User.user_id)               |
| `property_id`    | UUID      | Foreign key referencing the `Property` related to the message.    | Optional, Foreign Key (Property.property_id)       |
| `application_id` | UUID      | Foreign key referencing the `Application` related to the message. | Optional, Foreign Key (Application.application_id) |
| `content`        | Text      | The message content.                                              | Not Null                                           |
| `sent_at`        | Timestamp | Timestamp when the message was sent.                              | Not Null, Default: Current Timestamp               |
| `is_read`        | Boolean   | Indicates if the message has been read by the receiver.           | Not Null, Default: False                           |

### 2.7. Payment

Represents a payment made by a guest to a host.

| Field Name   | Data Type | Description               | Constraints |
| ------------ | --------- | ------------------------- | ----------- |
| `payment_id` | UUID      | Unique identifier for the |             |
