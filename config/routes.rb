Rails.application.routes.draw do
  # Used by load balancers / uptime monitors. Returns 200 if the app boots.
  get "up" => "rails/health#show", as: :rails_health_check

  # Interactive OpenAPI docs (Swagger UI) at /api-docs, serving the spec
  # hand-written at swagger/v1/openapi.yaml.
  mount Rswag::Ui::Engine => "/api-docs"
  mount Rswag::Api::Engine => "/api-docs"

  namespace :api do
    namespace :v1 do
      get "health", to: "health#show"

      namespace :auth do
        post "register", to: "registrations#create"
        post "login", to: "sessions#create"
      end

      get "me", to: "me#show"

      resources :clients, only: %i[index create show update]

      resources :matters, only: %i[index create show update] do
        member do
          post :close
          post :archive
          get "audit_events", to: "audit_events#matter_index"
        end

        resources :members, only: %i[index create update destroy], controller: "matter_memberships"
        resources :documents, only: %i[index create], controller: "documents"
      end

      resources :documents, only: %i[show update destroy] do
        collection { get :search }

        member do
          post "check_out", action: :check_out
          delete "check_out", action: :check_in
          post :restore
          get "audit_events", to: "audit_events#document_index"
        end

        resources :versions, only: %i[index create], controller: "document_versions"
      end

      resources :document_versions, only: %i[show] do
        member { get :download }
      end

      resources :audit_events, only: %i[index]
    end
  end
end
