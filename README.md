# DailyTick - Todo List App with Eisenhower Matrix

DailyTick is a modern todo list application that helps users organize tasks using the Eisenhower Matrix methodology for better productivity and task management.

## Features

- **CRUD Operations**: Create, Read, Update, Delete tasks
- **Eisenhower Matrix**: Categorize tasks as Important/Urgent, Important/Not Urgent, Not Important/Urgent, Not Important/Not Urgent
- **Urgent Tab**: View tasks marked as urgent or with approaching deadlines
- **Efficiency Analytics**: Track user efficiency and completion rates
- **Print Functionality**: Print todos in Simple or Eisenhower Matrix format
- **User Authentication**: Secure login/signup system

## Tech Stack

- **Backend**: Node.js with Fastify
- **Database**: PostgreSQL with Drizzle ORM
- **Frontend**: Served directly from backend
- **Language**: TypeScript
- **API**: Versioned REST API (/api/v2/...)

## Project Structure

```
src/
├── db/           # Database schema and migrations
├── routes/       # API route definitions
├── controllers/  # Request handlers
├── services/     # Business logic
├── repositories/ # Data access layer
├── middleware/   # Authentication, validation middleware
├── utils/        # Utility functions
├── types/        # TypeScript type definitions
├── public/       # Static assets (CSS, JS)
└── views/        # HTML templates
```

## Getting Started

1. Clone the repository
2. Install dependencies: `npm install`
3. Set up environment variables (copy `.env.example` to `.env`)
4. Set up PostgreSQL database
5. Run database migrations: `npm run db:push`
6. Start development server: `npm run dev`

## Development

- `npm run dev` - Start development server with hot reload
- `npm run build` - Build for production
- `npm start` - Start production server
- `npm run db:push` - Push schema changes to database
- `npm run db:studio` - Open Drizzle Studio for database management
- `npm test` - Run tests

## License

MIT