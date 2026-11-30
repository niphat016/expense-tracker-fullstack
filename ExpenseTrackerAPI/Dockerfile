# Multi-stage Dockerfile for ExpenseTrackerAPI (.NET 11)
# Note: If your cloud host only supports .NET 8/9, change TargetFramework in ExpenseTrackerAPI.csproj and the image tags below to 8.0 or 9.0.

FROM mcr.microsoft.com/dotnet/sdk:11.0 AS build
WORKDIR /src

COPY ["ExpenseTrackerAPI.csproj", "./"]
RUN dotnet restore "ExpenseTrackerAPI.csproj"

COPY . .
RUN dotnet publish "ExpenseTrackerAPI.csproj" -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:11.0 AS final
WORKDIR /app

ENV ASPNETCORE_ENVIRONMENT=Production
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080

COPY --from=build /app/publish .
RUN mkdir -p /app/wwwroot/uploads

ENTRYPOINT ["dotnet", "ExpenseTrackerAPI.dll"]
