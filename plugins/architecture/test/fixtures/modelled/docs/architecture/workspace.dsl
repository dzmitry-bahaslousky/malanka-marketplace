workspace "Library" "Architecture of a small public library service." {

    properties {
        structurizr.inspection.model.softwaresystem.documentation ignore
        structurizr.inspection.model.softwaresystem.decisions ignore
    }

    model {
        reader = person "Reader" "Looks for books and reserves them."
        email = softwareSystem "Email Service" "Delivers emails to readers." "External"

        library = softwareSystem "Library" "Lets readers find and reserve books." {
            web = container "Web App" "Shows the catalogue and reservations." "React"
            api = container "API" "Handles search and reservations." "Java, Spring Boot"
            db = container "Database" "Stores books and reservations." "PostgreSQL" "Database"
        }

        reader -> web "Searches and reserves books using" "HTTPS"
        web -> api "Sends searches and reservations to" "JSON/HTTPS"
        api -> db "Reads and writes books and reservations in" "JDBC"
        api -> email "Sends reservation notices through" "SMTP"
    }

    views {
        systemContext library "context" "Who uses the library and what it depends on." {
            include *
            autoLayout lr
        }

        container library "containers" "The running parts of the library." {
            include *
            autoLayout lr
        }

        styles {
            element "Element" {
                background #1168bd
                color #ffffff
            }
            element "Person" {
                shape person
                background #08427b
            }
            element "External" {
                background #6b6b6b
            }
            element "Database" {
                shape cylinder
            }
        }
    }

    configuration {
        scope softwareSystem
    }
}
